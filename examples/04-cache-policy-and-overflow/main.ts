// The page's cache policy decides whether tags are written; too many tags switch caching off.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialQuery } from '@exponentialcms/qwik';
import { mockSite, show } from '../_mock/site.js';
import { requestEvent } from '../_mock/qwik.js';

const many = Array.from({ length: 4000 }, (_, i) => `c${i}`);
const site = mockSite({
  operations: {
    Small: () => ({ data: { ok: true }, cacheTags: ['ez-all', 'c1'] }),
    Huge: () => ({ data: { ok: true }, cacheTags: many }),
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch });

// a private page (onGet set private): no tags, and its CDN cache headers go
const priv = requestEvent('https://www.example.com/account', { cacheControl: 'private, max-age=0' });
priv.headers.set('Surrogate-Control', 'max-age=60');
await exponentialQuery(priv, client, 'query Small { ok }', undefined, { cdn: 'fastly' });
assert.equal(priv.headers.get('Surrogate-Key'), null);
assert.equal(priv.headers.get('Surrogate-Control'), null);

// a page that sets a cookie is made private
const cookie = requestEvent('https://www.example.com/');
cookie.headers.set('Set-Cookie', 'theme=dark');
await exponentialQuery(cookie, client, 'query Small { ok }', undefined, { cdn: 'cloudflare' });
assert.equal(cookie.headers.get('Cache-Control'), 'private, no-store');

// too many tags for one header: no tags, no CDN caching, no-store by default ...
const big = requestEvent('https://www.example.com/', { cacheControl: 'public, s-maxage=600' });
await exponentialQuery(big, client, 'query Huge { ok }', undefined, { cdn: 'cloudflare' });
show(big.headers.get('Cache-Control'));
assert.equal(big.headers.get('Cache-Control'), 'no-store');
assert.equal(big.headers.get('Cache-Tag'), null);

// ... or a short public lifetime you choose; a later loader cannot tag the page again
const short = requestEvent('https://www.example.com/', { cacheControl: 'public, s-maxage=600' });
await exponentialQuery(short, client, 'query Huge { ok }', undefined, { cdn: 'cloudflare', overflowCacheControl: 'public, max-age=60' });
await exponentialQuery(short, client, 'query Small { ok }', undefined, { cdn: 'cloudflare' });
assert.equal(short.headers.get('Cache-Control'), 'public, max-age=60');
assert.equal(short.headers.get('Cache-Tag'), null);
