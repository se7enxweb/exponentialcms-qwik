// Several loaders of one page: each adds its tags to the same header; a prefix for several sites in one CDN zone.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialQuery } from '@exponentialcms/qwik';
import { mockSite, show } from '../_mock/site.js';
import { requestEvent } from '../_mock/qwik.js';

const site = mockSite({
  operations: {
    Page: () => ({ data: { node: { name: 'News' } }, cacheTags: ['ez-all', 'c58', 'l60'] }),
    Menu: () => ({ data: { children: { nodes: [{ name: 'Fitness' }] } }, cacheTags: ['ez-all', 'pl2', 'c70'] }),
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch });
const ev = requestEvent('https://www.example.com/news', { cacheControl: 'public, s-maxage=600' });

// usePage and useMenu run in parallel and share ev.headers
await Promise.all([
  exponentialQuery(ev, client, 'query Page { node(urlAlias: "news") { name } }', undefined, { cdn: 'fastly', prefix: 'blog-' }),
  exponentialQuery(ev, client, 'query Menu { children(parentId: 2) { nodes { name } } }', undefined, { cdn: 'fastly', prefix: 'blog-' }),
]);
const tags = (ev.headers.get('Surrogate-Key') ?? '').split(' ').sort();
show(tags);
assert.deepEqual(tags, ['blog-c58', 'blog-c70', 'blog-ez-all', 'blog-l60', 'blog-pl2']);

// the default CDN is exponential: X-Exponential-Cache-Tags, space separated
const plain = requestEvent('https://www.example.com/');
await exponentialQuery(plain, client, 'query Page { node(urlAlias: "") { name } }');
assert.equal(plain.headers.get('X-Exponential-Cache-Tags'), 'ez-all c58 l60');
