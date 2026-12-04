// Drafts in a loader: the preview cookie switches to previewDocument and makes the page private.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialQuery } from '@exponentialcms/qwik';
import { mockSite, show } from '../_mock/site.js';
import { requestEvent } from '../_mock/qwik.js';

const site = mockSite({
  operations: {
    Page: () => ({ data: { node: { name: 'Published title' } }, cacheTags: ['ez-all', 'c312'] }),
    Draft: (req) => ({ data: { node: { name: `Draft title (token ${String(req.variables?.['token'])})` } } }),
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch });
const PAGE = 'query Page($alias: String!) { node(urlAlias: $alias) { name } }';
// alias the preview field as `node`, so the component reads the same shape in both cases
const DRAFT = 'query Draft($alias: String!, $token: String!) { node: preview(token: $token) { name } }';
type Data = { node: { name: string } | null };

// 1. with the cookie (read through Qwik's cookie store): the draft, and a private page
const ev = requestEvent('https://www.example.com/news', { cookies: { exp_preview: 'exp1.abc' }, cacheControl: 'public, s-maxage=600' });
ev.headers.set('CDN-Cache-Control', 'max-age=600');
const draft = await exponentialQuery<Data>(ev, client, PAGE, { alias: 'news' }, { cdn: 'cloudflare', previewDocument: DRAFT });
show(draft.node?.name, ev.headers.get('Cache-Control'));
assert.equal(draft.node?.name, 'Draft title (token exp1.abc)');
assert.deepEqual(site.requests[0]?.variables, { alias: 'news', token: 'exp1.abc' });
assert.equal(ev.headers.get('Cache-Control'), 'private, no-store');
assert.equal(ev.headers.get('Cache-Tag'), null);
assert.equal(ev.headers.get('CDN-Cache-Control'), null);
assert.equal(ev.headers.get('Vary'), 'Cookie');

// 2. the cookie from the Cookie header works too (no cookie store)
const viaHeader = { request: new Request('https://www.example.com/news', { headers: { Cookie: 'exp_preview=exp1.abc' } }), headers: new Headers() };
await exponentialQuery<Data>(viaHeader, client, PAGE, { alias: 'news' }, { previewDocument: DRAFT });
assert.equal(site.requests[1]?.operationName, 'Draft');

// 3. a malformed cookie value: the published document runs, but the page is still private
const odd = requestEvent('https://www.example.com/news', { cookies: { exp_preview: 'not a token!' } });
const published = await exponentialQuery<Data>(odd, client, PAGE, { alias: 'news' }, { previewDocument: DRAFT });
assert.equal(published.node?.name, 'Published title');
assert.equal(odd.headers.get('Cache-Control'), 'private, no-store');

// 4. without previewDocument the cookie still makes the page private
const noDraftDoc = requestEvent('https://www.example.com/news', { cookies: { exp_preview: 'exp1.abc' } });
await exponentialQuery<Data>(noDraftDoc, client, PAGE, { alias: 'news' });
assert.equal(site.requests.at(-1)?.operationName, 'Page');
assert.equal(noDraftDoc.headers.get('Cache-Control'), 'private, no-store');

// 5. a custom cookie name
const named = requestEvent('https://www.example.com/news', { cookies: { '__Host-exp_preview': 'exp1.abc' } });
await exponentialQuery<Data>(named, client, PAGE, { alias: 'news' }, { previewDocument: DRAFT, previewCookie: '__Host-exp_preview' });
assert.equal(site.requests.at(-1)?.operationName, 'Draft');
