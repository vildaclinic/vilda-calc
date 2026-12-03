import { describe, expect, it, vi } from 'vitest';
import { loadBrowserScript } from '../support/load-browser-script.mjs';

const network = loadBrowserScript('vilda_init.js', {}).VildaNetworkBody;

function response(parts, declared) {
  const cancel = vi.fn(), releaseLock = vi.fn();
  const read = vi.fn(async () => parts.length
    ? { done: false, value: new TextEncoder().encode(parts.shift()) } : { done: true });
  const reader = { read, cancel, releaseLock };
  const packet = { headers: new Headers(declared === null ? {} : { 'Content-Length': String(declared) }),
    body: { getReader: () => reader } };
  return { packet, reader };
}

describe('bounded network responses', () => {
  it('reads a valid UTF-8 document exactly at its byte limit', async () => {
    const { packet, reader } = response(['{"a":"', 'ą', '"}'], null);
    await expect(network.json(packet, 10)).resolves.toEqual({ a: 'ą' });
    expect(reader.cancel).not.toHaveBeenCalled();
    expect(reader.releaseLock).toHaveBeenCalledOnce();
  });
  it.each([null, 2])('cancels a stream as soon as the sum exceeds its budget (length %s)', async declared => {
    const { packet, reader } = response(['12', '34', '56'], declared);
    await expect(network.bytes(packet, 3)).rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' });
    expect(reader.read).toHaveBeenCalledTimes(2);
    expect(reader.cancel).toHaveBeenCalledOnce();
    expect(reader.releaseLock).toHaveBeenCalledOnce();
  });
  it('cancels a declared oversized body before the first read', async () => {
    const { packet, reader } = response(['12'], 5);
    await expect(network.bytes(packet, 4)).rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' });
    expect(reader.read).not.toHaveBeenCalled();
    expect(reader.cancel).toHaveBeenCalledOnce();
  });
});
