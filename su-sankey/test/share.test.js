import assert from 'node:assert/strict';
import test from 'node:test';
import { createShareUrl, readSharedSource, shortenShareUrl } from '../demo/share.js';

const page = 'https://example.test/artifacts/su-sankey/';

test('share links round-trip Unicode Mermaid source in a compressed, URL-safe fragment', async () => {
  const source = `sankey\n${'Caf\u00e9,R&D #1,5\n'.repeat(100)}`;
  const url = new URL(await createShareUrl(`${page}?previous=1#old`, source));
  assert.equal(url.origin + url.pathname, page);
  assert.equal(url.search, '');
  assert.match(url.hash, /^#su=v1\.[a-zA-Z0-9_-]+$/);
  assert.ok(url.href.length < source.length);
  assert.equal(await readSharedSource(url.hash), source);
});

test('invalid links and oversized diagrams fail without rendering', async () => {
  await assert.rejects(readSharedSource('#su=v2.ABCD'), /invalid or too large/);
  await assert.rejects(readSharedSource('#su=v1.ABCD'), /Could not decode/);
  const oversized = 'x'.repeat(1024 * 1024 + 1);
  await assert.rejects(createShareUrl(page, oversized), /1 MiB/);
  const compressed = new Uint8Array(await new Response(
    new Blob([oversized]).stream().pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer());
  await assert.rejects(readSharedSource(`#su=v1.${Buffer.from(compressed).toString('base64url')}`), /too large/);
});

test('shortening sends the full fragment and accepts only links on the expected shortener', async (t) => {
  const full = await createShareUrl(page, 'sankey\nA,B,3\n');
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('https://da.gd/AbC123\n'));
  assert.equal(await shortenShareUrl(full), 'https://da.gd/AbC123');
  const [endpoint, options] = fetch.mock.calls[0].arguments;
  assert.equal(endpoint.origin + endpoint.pathname, 'https://da.gd/s');
  assert.equal(endpoint.searchParams.get('url'), full);
  assert.equal(options.credentials, 'omit');

  fetch.mock.mockImplementation(async () => new Response('https://example.test/invalid'));
  await assert.rejects(shortenShareUrl(full), /valid short URL/);
  await assert.rejects(shortenShareUrl(`${full}${'x'.repeat(7000)}`), /too large to shorten/);
  assert.equal(fetch.mock.callCount(), 2);
});
