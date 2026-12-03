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
