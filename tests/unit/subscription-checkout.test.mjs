import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../../inline_subskrypcja_00.js', import.meta.url), 'utf8');
const initSource = readFileSync(new URL('../../vilda_init.js', import.meta.url), 'utf8');
const valid = 'https://buy.stripe.com/test_sample?client_reference_id=sample-slot';

function subscriptionPage() {
  const location = { href: 'subskrypcja.html' };
  const button = { textContent: 'Kup subskrypcję' };
  const status = {};
  const controls = { subTrialBtn: {}, subTrialStatus: {}, subBuyBtn: button, subBuyStatus: status };
  const fetch = vi.fn();
  const window = {
    location,
    VildaVault: {
      isUnlocked: () => true,
      getSyncMaterial: async () => ({ slotId: 'sample-slot', authToken: 'fictional' })
    }
  };
  const context = { window, URL, fetch, TextDecoder, setTimeout() {},
    document: { getElementById: id => controls[id], addEventListener() {} } };
  runInNewContext(initSource, context);
  runInNewContext(source, context);
  return { button, status, location, fetch };
}

describe('subscription checkout', () => {
  it.each([
    undefined, '', '/somewhere', 'http://buy.stripe.com/test_sample',
    'https://example.org/', 'https://buy.stripe.com/',
    'https://buy.stripe.com/test_sample?client_reference_id=other-slot'
  ])('keeps the subscription page open and permits retry for %s', async url => {
    const page = subscriptionPage();
    page.fetch.mockResolvedValueOnce(Response.json({ url })).mockResolvedValueOnce(Response.json({ url: valid }));
    await page.button.onclick();
    expect(page.location.href).toBe('subskrypcja.html');
    expect(page.status.className).toContain('--error');
    expect(page.button.textContent).toBe('Kup subskrypcję');
    expect(page.button.disabled).toBe(false);
    await page.button.onclick();
    expect(page.location.href).toBe(valid);
  });
});

// P-SUBSKRYPCJA-PROBA
describe('subskrypcja: okres próbny', () => {
  async function strona(opcje = {}) {
    let zmiana;
    const controls = { subTrialBtn: {}, subTrialStatus: {}, subBuyBtn: {}, subBuyStatus: {} };
    const fetch = vi.fn(async () => opcje.trial?.() ?? new Response('{}', { status: 404 }));
    const window = {
      location: { href: 'subskrypcja.html', reload: vi.fn() },
      VildaVault: {
        isUnlocked: () => true, getCurrentUser: () => ({ userId: 'fikcyjne' }),
        getSyncMaterial: async () => ({ slotId: 'sample-slot', authToken: 'fictional' })
      },
      VildaProAccess: { hasAccess: () => Boolean(opcje.pro), getSnapshot: () => opcje.plan || null, getDisplayState: () => opcje.stan || 'free', setPlan: vi.fn() },
      VildaSyncIntegration: { serverContactAllowed: () => !opcje.bezSerwera }
    };
    const context = { window, URL, fetch, TextDecoder, TextEncoder, AbortSignal, crypto,
      setTimeout: (f, ms, ...x) => (ms === 0 ? globalThis.setTimeout(f, 0, ...x) : 0),
      document: { getElementById: id => controls[id], addEventListener(nazwa, f) { if (nazwa === 'vildaProAccessChanged') zmiana = f; } } };
    runInNewContext(initSource, context);
    runInNewContext(source, context);
    await new Promise(gotowe => { globalThis.setTimeout(gotowe, 25); });
    return { przycisk: controls.subTrialBtn, status: controls.subTrialStatus, fetch, window, opcje, zmiana };
  }
  const dzien = n => new Date(Date.now() + n * 864e5).toISOString();

  it.each([
    ['po terminie', () => Response.json({ plan: 'pro', validUntil: dzien(-3) }), true, 'zakończył się'],
    ['wykorzystana bez daty', () => Response.json({}, { status: 409 }), true, 'już wykorzystane'],
    ['w toku', () => Response.json({ plan: 'pro', validUntil: dzien(3) }), true, 'aktywny do'],
    ['nieużyta', () => Response.json({}, { status: 404 }), false, ''],
    ['błąd serwera', () => Response.json({}, { status: 503 }), false, '']
  ])('próba %s', async (_opis, trial, ukryty, tekst) => {
    const { przycisk, status } = await strona({ trial });
    expect(przycisk.hidden).toBe(ukryty);
    expect(status.textContent || '').toContain(tekst);
    if (!ukryty) expect([przycisk.textContent, przycisk.disabled]).toEqual(['Odblokuj 30 dni PRO za darmo →', false]);
  });

  it('płacące konto bez zapisanego terminu nie widzi oferty próby', async () => {
    const { przycisk, status, fetch } = await strona({ pro: true });
    expect(przycisk.hidden).toBe(true);
    expect(status.textContent).toBe('Plan PRO jest aktywny.');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('konto „tylko to urządzenie” nie pyta serwera samo', async () => {
    const { przycisk, fetch } = await strona({ bezSerwera: true });
    expect(fetch).not.toHaveBeenCalled();
    expect(przycisk.disabled).toBe(false);
  });

  it.each([[200, true], [409, true], [201, false]])('aktywacja z odpowiedzią %s', async (status, uzyta) => {
    const strony = await strona();
    strony.fetch.mockResolvedValueOnce(Response.json({ plan: 'pro', validUntil: status === 409 ? undefined : dzien(uzyta ? -3 : 30) }, { status }));
    await strony.przycisk.onclick();
    expect(strony.przycisk.hidden).toBe(uzyta);
    expect(strony.window.VildaProAccess.setPlan).toHaveBeenCalledTimes(uzyta ? 0 : 1);
    expect(strony.status.textContent).toMatch(uzyta ? /wykorzystane|zakończył się/ : /aktywowany/);
  });

  it('stary termin próby nie namawia do zakupu, dopóki plan jest sprawdzany', async () => {
    const { przycisk, status } = await strona({ stan: 'unknown', plan: { userId: 'fikcyjne', plan: 'pro', validUntil: dzien(-90) } });
    expect(przycisk.hidden).toBe(true);
    expect(status.textContent || '').toBe('');
  });

  it('po utracie PRO znika napis o aktywnym planie', async () => {
    const s = await strona({ pro: true });
    s.opcje.pro = false;
    s.zmiana();
    expect(s.status.textContent).toBe('');
  });

  it('błąd aktywacji zostaje na ekranie konta bez kontaktu z serwerem', async () => {
    const s = await strona({ bezSerwera: true });
    s.fetch.mockResolvedValueOnce(Response.json({}, { status: 503 }));
    await s.przycisk.onclick();
    s.zmiana();
    expect(s.status.textContent).toBe('Błąd: Błąd serwera 503');
  });
});
