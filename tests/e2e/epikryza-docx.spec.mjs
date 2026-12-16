import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

async function prepare(page) {
  await page.goto('/tests/fixtures/service-worker-runner.html');
  await page.evaluate(() => {
    window.VildaProAccess = { hasAccess: () => true };
    const session = window.fixture = { generation: 1, user: 'fictional-account', copies: [], downloads: [] };
    window.VildaVault = {
      getCurrentUser: () => ({ userId: session.user }), isUnlocked: () => !!session.user,
      captureSyncOperationSession: () => session.generation,
      assertSyncOperationSession: token => token === session.generation,
      onLock: handler => { session.lock = handler; }, getPatient: async () => null,
    };
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: async text => { session.copies.push(text); } } });
    document.addEventListener('click', event => {
      if (event.target.download) session.downloads.push(event.target.download);
    });
    const base = document.createElement('base');
    base.href = '/';
    document.head.appendChild(base);
  });
  await page.addScriptTag({ url: '/vilda_visit_context.js' });
  await page.addScriptTag({ url: '/vilda_epicrisis.js' });
  await page.addScriptTag({ url: '/vilda_epicrisis_ui.js' });
}

test('eksport epikryzy pozwala ponowić próbę i używa przypiętego JSZip', async ({ page }) => {
  const zip = await readFile(new URL('../../jszip.min.js', import.meta.url));
  const remote = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  let available = false;
  await page.route(/\/jszip\.min\.js\?v=\d+$/, route => route.abort());
  await page.route(remote, route => available
    ? route.fulfill({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: zip })
    : route.abort());
  await prepare(page);
  await page.evaluate(() => window.VildaEpicrisisUI.show());
  const footer = page.locator('#epi-footer');
  for (let step = 0; step < 4; step += 1) await footer.getByRole('button', { name: /Dalej/ }).click();
  await footer.getByRole('button', { name: /Generuj epikryzę/ }).click();
  const exportButton = page.getByRole('button', { name: 'Pobierz .docx' });
  const dialog = page.waitForEvent('dialog').then(async alert => {
    const message = alert.message();
    await alert.dismiss();
    return message;
  });
  await exportButton.click();
  expect(await dialog).toContain('biblioteki do generowania .docx');
  await expect(exportButton).toBeEnabled();

  available = true;
  const downloaded = page.waitForEvent('download');
  await exportButton.click();
  expect((await downloaded).suggestedFilename()).toMatch(/\.docx$/);
  for (const script of await page.locator('script[src="' + remote + '"]').all()) {
    await expect(script).toHaveAttribute('crossorigin', 'anonymous');
    await expect(script).toHaveAttribute('integrity', /^sha384-/);
  }
});

// Real production collector, wizard and visit context, with a controllable
// account boundary. Several changes deliberately emit no UI notifications.
test('epikryza sprawdza właściciela także przy kliknięciu bez zdarzenia zmiany wizyty', async ({ page }) => {
  await prepare(page);
  await page.evaluate(() => {
    window.fixture.begin = () => {
      sessionStorage.setItem('vildaCurrentPatientId', 'fictional-A');
      window.VildaVisitContext.beginNew({ patientId: 'fictional-A' });
      window.VildaEpicrisisUI.show();
    };
    window.fixture.next = () => document.querySelector('#epi-footer button:last-child').click();
    window.fixture.advance = count => { for (let i = 0; i < count; ++i) window.fixture.next(); };
    window.fixture.begin();
    window.fixture.advance(1);
    document.querySelector('#epi-birth-weight').value = '1234';
    window.fixture.advance(3);
  });
  const wizard = page.locator('#vilda-epicrisis-overlay');
  const generate = wizard.getByRole('button', { name: /Generuj epikryzę/ });
  await expect(generate).toBeVisible();
  await generate.evaluate(button => {
    window.VildaVisitContext.beginNew({ patientId: 'fictional-A' });
    button.click();
  });
  await expect(wizard).toHaveCount(0);

  await page.evaluate(() => { window.fixture.begin(); window.fixture.advance(5); });
  await expect(wizard.locator('textarea')).not.toHaveValue(/1234/);
  const marker = 'Fikcyjna treść do skopiowania';
  await wizard.locator('textarea').fill(marker);
  await wizard.getByText('Kopiuj tekst').click();
  expect(await page.evaluate(() => window.fixture.copies)).toEqual([marker]);
  await wizard.getByText('Generuj ponownie').evaluate(button => {
    window.fixture.generation++;
    button.click();
  });
  await expect(wizard).toHaveCount(0);

  for (const [action, change] of [['Kopiuj tekst', 'patient'], ['Pobierz .docx', 'account'],
    ['Kopiuj tekst', 'session'], ['Pobierz .docx', 'visit']]) {
    const status = await page.evaluate(({ action, change }) => {
      const fixture = window.fixture;
      fixture.begin();
      fixture.advance(5);
      const output = document.querySelector('#vilda-epicrisis-overlay textarea');
      const button = [...document.querySelectorAll('#vilda-epicrisis-overlay button')].find(b => b.textContent === action);
      if (change === 'patient') sessionStorage.setItem('vildaCurrentPatientId', 'fictional-B');
      if (change === 'account') fixture.user = 'fictional-account-2';
      if (change === 'session') ++fixture.generation;
      if (change === 'visit') window.VildaVisitContext.clear();
      button.click();
      return { cleared: output.value === '', copies: fixture.copies, downloads: fixture.downloads,
        triedZip: !!document.querySelector('script[src*="jszip"]') };
    }, { action, change });
    expect(status, change).toEqual({ cleared: true, copies: [marker], downloads: [], triedZip: false });
    await expect(wizard).toHaveCount(0);
  }
  await page.evaluate(() => { window.fixture.begin(); window.fixture.next(); window.fixture.lock(); });
  await expect(wizard).toHaveCount(0);
  await page.evaluate(() => {
    window.fixture.begin();
    window.fixture.advance(5);
    window.VildaVisitContext.clear();
  });
  await expect(wizard).toHaveCount(0);
});

test('epikryza odrzuca spóźniony DOCX po cofnięciu, wyczyszczeniu, A → B → A i ponownym otwarciu', async ({ page }) => {
  await prepare(page);
  for (const change of ['retry', 'clear', 'switch', 'close', 'silent']) {
    const result = await page.evaluate(async change => {
      const id = 'fictional-A';
      const load = patientId => {
        sessionStorage.setItem('vildaCurrentPatientId', patientId);
        document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId } }));
      };
      load(id);
      window.VildaVisitContext.beginNew({ patientId: id });
      let finish;
      window.JSZip = class {
        file() {}
        generateAsync() { return new Promise(resolve => { finish = resolve; }); }
      };
      const wizard = () => document.getElementById('vilda-epicrisis-overlay');
      const show = () => {
        window.VildaEpicrisisUI.show();
        for (let i = 0; i < 5; i++) document.querySelector('#epi-footer button:last-child').click();
      };
      show();
      const previous = wizard().querySelector('textarea');
      const buttons = [...wizard().querySelectorAll('button')];
      const copy = buttons.find(b => b.textContent === 'Kopiuj tekst');
      const retry = buttons.find(b => b.textContent === 'Generuj ponownie');
      buttons.find(b => b.textContent === 'Pobierz .docx').click();
      if (change === 'retry') retry.click();
      if (change === 'clear') window.dispatchEvent(new Event('vilda:user-state-cleared'));
      if (change === 'switch') { load('fictional-B'); load(id); }
      if (change === 'close') window.VildaEpicrisisUI.close();
      if (change === 'silent') window.VildaVisitContext.beginNew({ patientId: id });
      if (change !== 'silent' && change !== 'retry') {
        if (wizard()) throw new Error('Poprzedni kreator pozostał na ekranie');
        show();
      }
      finish(new Blob(['fictional']));
      await Promise.resolve();
      const cleared = previous.value === '';
      previous.value = 'Spóźniony tekst z pierwszego okna';
      copy.click();
      retry.click();
      const step = !wizard() ? 'closed' : wizard().querySelector('textarea') ? 'result' : 'questions';
      window.VildaEpicrisisUI.close();
      return { step, cleared, copies: window.fixture.copies, downloads: window.fixture.downloads };
    }, change);
    expect(result, change).toEqual({ step: change === 'silent' ? 'closed' : change === 'retry' ? 'questions' : 'result',
      cleared: true, copies: [], downloads: [] });
  }
});

test('przycisk karty wzrastania nie pobiera poprzednich danych, nawet gdy odczyt kolejnej karty trwa', async ({ page }) => {
  await prepare(page);
  const fields = await page.evaluate(async () => {
    const actions = document.createElement('div');
    actions.id = 'advReportActions';
    document.body.append(actions);
    window.VildaEpicrisisUI.inject();
    const responses = [];
    window.VildaVault.getPatient = () => new Promise(resolve => {
      responses.push(weight => resolve({ snapshots: [{ payload: { perinatal: { birthWeightG: weight } } }] }));
    });
    function select(patientId) {
      sessionStorage.setItem('vildaCurrentPatientId', patientId);
      window.VildaVisitContext.beginNew({ patientId });
      document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId } }));
    }
    function birth() {
      document.querySelector('#advEpicrisisBtn').click();
      document.querySelector('#epi-footer button:last-child').click();
      const value = document.querySelector('#epi-birth-weight').value;
      window.VildaEpicrisisUI.close();
      return value;
    }
    select('fictional-A');
    responses[0](1234);
    await Promise.resolve();
    const first = birth();
    select('fictional-B');
    const pending = birth();
    select('fictional-A');
    responses[2](2345);
    await Promise.resolve();
    responses[1](3456);
    await Promise.resolve();
    const returned = birth();
    window.fixture.generation++;
    const nextSession = birth();
    return { first, pending, returned, nextSession };
  });
  expect(fields).toEqual({ first: '1234', pending: '', returned: '2345', nextSession: '' });
});

test('również ręczne kopiowanie i zapasowa droga bez Clipboard API wymagają tej samej sesji', async ({ page }) => {
  await prepare(page);
  const result = await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    const copied = [];
    document.execCommand = () => { copied.push(document.querySelector('#vilda-epicrisis-overlay textarea').value); };
    const open = () => {
      window.VildaEpicrisisUI.show();
      for (let i = 0; i < 5; i++) document.querySelector('#epi-footer button:last-child').click();
      const wizard = document.querySelector('#vilda-epicrisis-overlay');
      const output = wizard.querySelector('textarea');
      output.value = 'Tekst fikcyjny';
      return { output, copy: [...wizard.querySelectorAll('button')].find(b => b.textContent === 'Kopiuj tekst') };
    };
    const first = open();
    first.copy.click();
    window.fixture.generation++;
    first.copy.click();
    const second = open();
    window.fixture.user = 'inna-sesja';
    const blocked = !second.output.dispatchEvent(new Event('copy', { cancelable: true, bubbles: true }));
    return { copied, blocked, values: [first.output.value, second.output.value] };
  });
  expect(result).toEqual({ copied: ['Tekst fikcyjny'], blocked: true, values: ['', ''] });
});

test('Gabinet bierze dane z wybranej wizyty, również gdy najnowsza wersja karty ma inne wartości', async ({ page }) => {
  await prepare(page);
  await page.evaluate(() => { window.__VILDA_HOME_GABINET_PREVIEW__ = true; });
  await page.addScriptTag({ url: '/vilda_perinatal_source.js' });
  const result = await page.evaluate(async () => {
    const patientId = 'fictional-A';
    sessionStorage.setItem('vildaCurrentPatientId', patientId);
    window.VildaPanelPacjent = {
      wlasciciel: () => patientId, nieaktualny: () => false,
      captureWriteAuthority: () => ({}), isWriteAuthorityCurrent: () => true,
    };
    window.VildaVault.getPatient = async () => ({ snapshots: [{ payload: { perinatal: { birthWeightG: 3210 } } }] });
    const read = async weight => {
      window.VildaVisitContext.beginNew({ patientId });
      const visit = window.VildaVisitContext.capture(null, { patientId, readOnly: true });
      window.lastLoadedData = { visit, perinatal: weight ? { birthWeightG: weight } : null };
      document.dispatchEvent(new CustomEvent('vilda:patient-loaded', { detail: { patientId } }));
      await Promise.resolve();
      window.VildaEpicrisisUI.show();
      document.querySelector('#epi-footer button:last-child').click();
      return document.querySelector('#epi-birth-weight').value;
    };
    return [await read(2100), await read(null), await read(2800)];
  });
  expect(result).toEqual(['2100', '', '2800']);
});
