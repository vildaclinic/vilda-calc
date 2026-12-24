import { expect } from '@playwright/test';
import { expectShellSignIn, shellDocument, signIn } from './bezczynnosc-karta.mjs';
import { createFictionalAccount, fictionalPatient, shellFrame } from './centile-live-fixture.mjs';
import { visibleChromeMenu } from './chrome-menu-fixture.mjs';

// Wspólne kroki testów zmiany planu w otwartej karcie przeglądarki (P-PRO-HISTORY, decyzja
// właściciela 2026-12-22): zmiana planu bez przeładowania, okno „Odrzuć… / Anuluj” i sprawdzenie,
// że po odrzuceniu nic z poprzedniego planu nie zostało. Fikcyjne konto i fikcyjni pacjenci.

export const PRO_DO = '2099-12-31T23:59:59.000Z';
const NADTYTUL = 'Dane z innego planu lub sprzed zalogowania';
const TRESC = /^Wpisano je w innym planie albo przed zalogowaniem na to konto\. Nie można ich zapisać ani przenieść\. Odrzucenie usunie wszystko z formularza\. (Usunie też dane wpisane w innych kalkulatorach\. )?Zapisane karty pacjentów się nie zmienią\.$/;
export const BEZ_ZAPISU = 'Dane wpisano w innym planie lub przed zalogowaniem. Nie można ich zapisać. Wyczyść formularz, aby pracować dalej.';
// Strona otwarta po zmianie planu nie ma danych z poprzedniego planu. Zatrzymuje ją sam szkic.
const TRESC_SZKICU = /^W tej karcie przeglądarki czeka niezapisany szkic (z planu PRO|z planu bezpłatnego|sprzed zalogowania)\. Dopóki go nie odrzucisz, nie zapiszesz nowych danych\. Odrzucenie usunie szkic i wszystko, co jest teraz w formularzu\. (Usunie też dane wpisane w innych kalkulatorach\. )?Zapisane karty pacjentów się nie zmienią\.$/;
const OKNA = {
  dalej: { tytul: 'Odrzucić te dane i przejść dalej?', odrzuc: 'Odrzuć dane i przejdź dalej' },
  wyczysc: { tytul: 'Odrzucić te dane i wyczyścić formularz?', odrzuc: 'Odrzuć dane i wyczyść' },
  dalejSzkic: { tytul: 'Odrzucić szkic i przejść dalej?', odrzuc: 'Odrzuć szkic i przejdź dalej', nadtytul: 'Niezapisany szkic', tresc: TRESC_SZKICU },
  wyczyscSzkic: { tytul: 'Odrzucić szkic i wyczyścić formularz?', odrzuc: 'Odrzuć szkic i wyczyść', nadtytul: 'Niezapisany szkic', tresc: TRESC_SZKICU },
};
export const SZKIC = { lastName: 'Testowa', firstName: 'Ewa', age: '9', ageMonths: '0', height: '135', weight: '30' };

// Komunikaty aplikacji. Stały komunikat „Trwa przygotowanie…” był objawem błędu.
// Ostrzeżenie samej przeglądarki przed odświeżeniem strony nie ma treści i zostaje przyjęte.
export function sluchaj(page) {
  const komunikaty = [];
  page.on('dialog', okno => {
    if (okno.type() !== 'beforeunload') komunikaty.push(okno.message());
    okno.accept().catch(() => {});
  });
  return komunikaty;
}

export async function siecZamknieta(page) {
  await page.route(url => url.protocol.startsWith('http') && url.hostname !== '127.0.0.1', route => route.abort());
}

export async function ustawPlan(plan, ...dokumenty) {
  for (const dokument of dokumenty) {
    await dokument.evaluate(([nazwa, doKiedy]) => {
      window.useFictionalPlan(window.VildaProAccess);
      window.VildaProAccess.setPlan(nazwa, nazwa === 'pro' ? doKiedy : undefined);
    }, [plan, PRO_DO]);
    await dokument.waitForFunction(nazwa => window.VildaGrowthMode[nazwa]() === true, plan);
  }
}

// Plan znany od startu strony, jak po odświeżeniu.
export async function planPrzyStarcie(page, plan) {
  await page.addInitScript(([nazwa, doKiedy]) => {
    document.addEventListener('DOMContentLoaded', () => {
      window.useFictionalPlan(window.VildaProAccess);
      window.VildaProAccess.setPlan(nazwa, nazwa === 'pro' ? doKiedy : undefined);
    }, { once: true });
  }, [plan, PRO_DO]);
}
// To samo dla każdego następnego odświeżenia i każdej strony, także gdy plan zmienia się kilka razy.
export async function planPoOdswiezeniu(page, plan) {
  if (await page.evaluate(nazwa => { const byl = localStorage.getItem('__e2ePlan'); localStorage.setItem('__e2ePlan', nazwa); return byl; }, plan)) return;
  await page.addInitScript(() => { window.__e2ePlanPowloki = localStorage.getItem('__e2ePlan'); });
}
// Pytanie, które strona zadaje sama po otwarciu. Przyciski działają dopiero po sekundzie spokoju,
// żeby pisanie albo stuknięcie zaczęte przed pokazaniem okna nie było odpowiedzią.
export const pytanie = strona => strona.getByRole('dialog', { name: 'Odrzucić niezapisany szkic?', exact: true });
export async function gotowaOdpowiedz(strona) {
  await expect(pytanie(strona)).toBeVisible({ timeout: 30_000 });
  await expect(pytanie(strona)).not.toHaveClass(/vug--wait/, { timeout: 15_000 });
}
export async function odpowiedz(strona, tekst) {
  await expect(async () => {
    // Zmiana planu albo inne okno może w tej chwili zamknąć pytanie i zadać je od nowa.
    await gotowaOdpowiedz(strona);
    await pytanie(strona).getByRole('button', { name: tekst, exact: true }).click({ timeout: 2000 });
    await expect(pytanie(strona)).toHaveCount(0, { timeout: 300 });
  }).toPass({ timeout: 45_000 });
}
// Gość wpisał dane na Starcie, a konto otwarto na stronie bez formularza, np. w „Jednostkach lab.”. Szkic gościa
// nie wchodzi na konto i blokuje zapis. Lekarz odrzuca go na Starcie, zanim wczyta pacjenta, i wraca na stronę.
export async function odrzucSzkicGoscia(page, powrot) {
  const konto = () => page.evaluate(() => ({
    blokada: window.VildaPersistence.isGrowthSessionBlocked(),
    dane: [window.VildaPersistence.readMainSession(), window.VildaPersistence.readShared()?.sex ?? null],
    szkicGoscia: Object.values(sessionStorage).some(wartosc => wartosc.includes('"_vildaGrowthPlan":"guest"')),
  }));
  await expect.poll(konto).toEqual({ blokada: true, dane: [null, null], szkicGoscia: true });
  await page.goto('/index.html', { waitUntil: 'load' });
  await odpowiedz(page, 'Odrzuć szkic');
  await page.goto(powrot, { waitUntil: 'load' });
  await page.waitForFunction(() => window.VildaVault?.isUnlocked() && !document.documentElement.classList.contains('vilda-auth-locked'));
  await expect.poll(konto).toMatchObject({ blokada: false, szkicGoscia: false });
}
// Plan konta dotyczy wszystkich paneli powłoki, także tych, które wczytają się dopiero potem.
// Panel wczytany w tle bierze go na starcie z `__e2ePlanPowloki` (fixturePreferences).
export async function ustawPlanPowloki(page, plan) {
  await page.evaluate(nazwa => { window.__e2ePlanPowloki = nazwa; }, plan);
  for (const dokument of page.frames()) {
    if (await dokument.evaluate(() => !!window.VildaGrowthMode && !!window.useFictionalPlan)) await ustawPlan(plan, dokument);
  }
}

// Konto z dwojgiem fikcyjnych pacjentów. Plan ustawia test, bez usługi zewnętrznej.
export async function konto(page, plan, { powloka = false } = {}) {
  const komunikaty = sluchaj(page);
  await siecZamknieta(page);
  const strona = await createFictionalAccount(page, { shell: powloka, pro: plan === 'pro', waitForAccountReadyBeforeReload: true });
  await (powloka ? ustawPlanPowloki(page, plan) : ustawPlan(plan, page));
  const ids = await strona.evaluate(async rekordy => {
    const wynik = {};
    for (const [klucz, dane] of Object.entries(rekordy)) wynik[klucz] = (await window.VildaVault.savePatient(dane, { dedup: false })).patientId;
    return wynik;
  }, { a: fictionalPatient(), b: fictionalPatient({ firstName: 'Beata', sex: 'F', age: 12, height: 150, weight: 41 }) });
  return { strona, ids, komunikaty };
}

export async function wpisz(strona, dane = SZKIC) {
  // Po czyszczeniu formularza zapis szkicu rusza dopiero po chwili.
  await strona.waitForFunction(() => !window.__vildaPersistRestoring &&
    !window.VildaDataImportExport.isMainSessionAutosavePaused() && !window.VildaPersistence.isAutosaveSuppressed());
  for (const [id, wartosc] of Object.entries(dane)) await strona.locator('#' + id).fill(wartosc);
  await strona.locator('#' + Object.keys(dane).at(-1)).blur();
  // Szkic trafia do pamięci karty przeglądarki jak po każdej przerwie w pisaniu.
  await expect.poll(() => strona.evaluate(() => {
    window.vildaPersistFlushNow({ force: true });
    return sessionStorage.getItem('vildaMainSessionV1') || '';
  }), { timeout: 20_000 }).toContain(dane.lastName);
}

export const stan = strona => strona.evaluate(() => ({
  blokada: window.VildaPersistence.isGrowthSessionBlocked(),
  gotowe: window.VildaSaveStatusIndicator.getCurrentDecision().ready,
  pacjent: sessionStorage.getItem('vildaCurrentPatientId'),
  szkic: sessionStorage.getItem('vildaMainSessionV1'),
  pola: Object.fromEntries(['lastName', 'firstName', 'age', 'height', 'weight'].map(id => [id, document.getElementById(id)?.value ?? null])),
}));
// Po „Odrzuć” powłoka może wczytać pozostałe panele od nowa. Panel w trakcie wczytywania nie ma jeszcze stanu.
export const stanPoWczytaniu = strona => stan(strona).catch(() => ({}));
// Wizyta jest wczytana i niczego w niej nie zmieniono. Dopiero wtedy wpis jest zmianą tej wizyty.
export const bezZmian = strona => strona.waitForFunction(() => {
  const stanZapisu = window.VildaSaveStatusIndicator, decyzja = stanZapisu.getCurrentDecision();
  return decyzja.ready && decyzja.state === 'saved' && stanZapisu.getState() === 'saved';
});
export const kartoteka = strona => strona.evaluate(async () => {
  const sejf = window.VildaVault, ids = (await sejf.listPatients()).map(wiersz => wiersz.patientId).sort();
  return Promise.all(ids.map(id => sejf.getPatient(id)));
});

export function okno(strona, rodzaj) { return strona.getByRole('dialog', { name: OKNA[rodzaj].tytul, exact: true }); }

// Okno mówi, czyje to dane i co usunie. Nie proponuje zapisu ani przeniesienia.
export async function sprawdzOkno(strona, rodzaj) {
  const pytanie = okno(strona, rodzaj);
  await expect(pytanie).toBeVisible({ timeout: 30_000 });
  await expect(pytanie.locator('.vug-kicker')).toHaveText(OKNA[rodzaj].nadtytul || NADTYTUL);
  await expect(pytanie.locator('.vug-body').first()).toHaveText(OKNA[rodzaj].tresc || TRESC);
  await expect(pytanie.getByRole('button').filter({ visible: true })).toHaveText([OKNA[rodzaj].odrzuc, 'Anuluj']);
  return pytanie;
}
export async function anuluj(strona, rodzaj, przed) {
  const pytanie = await sprawdzOkno(strona, rodzaj);
  await pytanie.getByRole('button', { name: 'Anuluj', exact: true }).click();
  await expect(pytanie).toHaveCount(0);
  expect(await stan(strona)).toEqual(przed);
}
export async function odrzuc(strona, rodzaj) {
  const pytanie = await sprawdzOkno(strona, rodzaj);
  await pytanie.getByRole('button', { name: OKNA[rodzaj].odrzuc, exact: true }).click();
  await expect(pytanie).toHaveCount(0);
}
// Po odrzuceniu blokady nie ma, a w pamięci karty przeglądarki nie ma nic z poprzedniego planu.
export async function bezStarychDanych(strona, dane = SZKIC) {
  await expect.poll(async () => {
    const { blokada, szkic } = await stanPoWczytaniu(strona);
    return { blokada, stare: [dane.lastName, `"weight":${dane.weight}`].filter(tekst => (szkic || '').includes(tekst)) };
  }, { timeout: 30_000 }).toEqual({ blokada: false, stare: [] });
}

export const kafel = (strona, nazwa) => strona.locator(`#vhomeGabinetStart [data-entry="${nazwa}"]`);
export const lista = strona => strona.locator('.vilda-patient-database');
export async function otworzBaze(page, strona = page) {
  const menu = await visibleChromeMenu(page);
  await menu.getByRole('button', { name: 'Baza pacjentów', exact: true }).click();
  await expect(lista(strona)).toBeVisible({ timeout: 30_000 });
}
export async function wybierzZBazy(strona, id) {
  // Otwarta lista rysuje się jeszcze raz. Klik w chwili wymiany wiersza nie wybiera pacjenta.
  await strona.waitForFunction(pacjent => {
    const wiersz = document.querySelector(`.vilda-patient-database .pt-row[data-patient-id="${pacjent}"]`), bylo = window.__e2eWiersz;
    window.__e2eWiersz = wiersz;
    return !!wiersz && wiersz === bylo;
  }, id, { polling: 500 });
  await lista(strona).locator(`.pt-row[data-patient-id="${id}"] .pt-row-open`).click();
}
export async function kartaOtwarta(strona, id, imie) {
  await strona.waitForFunction(pacjent => sessionStorage.getItem('vildaCurrentPatientId') === pacjent &&
    !!document.querySelector('#vhomePatientOverview > .vilda-auth-card')?.getClientRects().length &&
    !!window.VildaHomeEncounter.state(pacjent).visitId && !window.VildaHomeEncounter.state(pacjent).busy, id);
  await expect(strona.locator('#vhomeGabinetHeader')).toContainText(imie);
}

// Powłoka: każdy panel ma własny formularz, a szkic jest wspólny.
const PANELE = { start: 'Start', docpro: 'DocPro', klirens: 'Kalkulator klirensu', lab: 'Jednostki laboratoryjne', steroidy: 'Steroidy',
  ustawienia: 'Ustawienia', cukrzyca: 'Cukrzyca', homa: 'HOMA-IR', gh: 'Dawka GH / IGF-1' };
export async function panel(page, klucz) {
  await page.evaluate(trasa => window.VildaShell.navigate(trasa), klucz);
  await expect(page.locator(`iframe.app-pane[title="${PANELE[klucz]}"]`)).toBeVisible({ timeout: 30_000 });
  const ramka = await shellFrame(page, PANELE[klucz]);
  await ramka.waitForFunction(() => window.VildaAuthUI?.isBootReady() && !document.documentElement.classList.contains('vilda-auth-locked'));
  return ramka;
}

// Konto istnieje, ale karta przeglądarki pracuje bez logowania.
export async function gosc(page, plan) {
  const { ids, komunikaty } = await konto(page, plan, { powloka: true });
  const dokument = await shellDocument(page);
  await page.evaluate(() => window.VildaVault.lock('manual'));
  await expectShellSignIn(page, dokument);
  await page.getByRole('button', { name: 'Korzystaj bez logowania', exact: true }).click();
  await page.waitForFunction(() => window.VildaGuestMode === true && !document.documentElement.classList.contains('vilda-auth-locked'));
  const start = await shellFrame(page);
  await start.waitForFunction(() => window.VildaAuthUI?.isBootReady());
  const wRamce = start.getByRole('button', { name: 'Korzystaj bez logowania', exact: true });
  if (await wRamce.isVisible()) await wRamce.click();
  await start.waitForFunction(() => window.VildaGrowthMode.free() && typeof window.collectUserData === 'function' &&
    !document.documentElement.classList.contains('vilda-auth-locked') && !window.__vildaPersistRestoring &&
    !window.VildaDataImportExport.isMainSessionRestorePending() && !window.VildaDataImportExport.isMainSessionAutosavePaused() &&
    !window.VildaPersistence.isAutosaveSuppressed());
  return { start, ids, komunikaty };
}
export async function zaloguj(page, plan) {
  await page.locator('button.chrome-menu-logout:visible').first().click();
  await expect(page.locator('#vilda-auth-ui-root')).toBeVisible();
  await signIn(page);
  await page.waitForFunction(() => [...document.querySelectorAll('iframe.app-pane')].every(ramka =>
    !ramka.contentWindow?.VildaVault || ramka.contentWindow.VildaVault.isUnlocked()));
  await ustawPlanPowloki(page, plan);
}
