import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, signWebhook } from '@exponentialcms/client';
import { exponentialQuery, onGetPreview, onGetPreviewExit, onPostWebhook, type RequestEventLike } from '../src/index.js';

function siteClient(tags = 'ez-all, c1, l2') {
  const calls: { query: string; variables: Record<string, unknown>; headers: Record<string, string> }[] = [];
  const client = createClient({
    url: 'https://cms.example.com',
    retry: false,
    fetch: async (_url, init) => {
      const body = JSON.parse(String(init.body)) as { query: string; variables?: Record<string, unknown> };
      calls.push({ query: body.query, variables: body.variables ?? {}, headers: init.headers as Record<string, string> });
      return new Response(JSON.stringify({ data: { node: { name: body.query.includes('preview') ? 'draft' : 'live' } } }), {
        headers: { 'Content-Type': 'application/json', 'X-Exponential-Cache-Tags': tags },
      });
    },
  });
  return { client, calls };
}

/** A fake RequestEvent of Qwik City: request, response headers, a cookie store, send(). */
function requestEvent(url: string, init: RequestInit = {}, cookies: Record<string, string> = {}) {
  const sent: Response[] = [];
  const ev = {
    request: new Request(url, init),
    headers: new Headers(),
    cookie: { get: (name: string) => (name in cookies ? { value: cookies[name] ?? '' } : null) },
    params: {},
    send: (response: Response) => void sent.push(response),
  };
  return { ev, sent };
}

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW = 'query ($alias: String!, $token: String!) { preview(token: $token) { name } }';

test('exponentialQuery tags the page and joins the tags of several loaders', async () => {
  const { client, calls } = siteClient();
  const { ev } = requestEvent('https://www.example.com/news', { headers: { Cookie: 'eZSESSID=abc' } });
  ev.headers.set('CDN-Cache-Control', 'max-age=3600');
  assert.deepEqual(await exponentialQuery(ev, client, PAGE, { alias: 'news' }, { cdn: 'cloudflare' }), { node: { name: 'live' } });
  assert.equal(ev.headers.get('Cache-Tag'), 'ez-all,c1,l2');
  const other = siteClient('ez-all, c9');
  await exponentialQuery(ev, other.client, PAGE, { alias: 'menu' }, { cdn: 'cloudflare' });
  assert.equal(ev.headers.get('Cache-Tag'), 'ez-all,c1,l2,c9');
  assert.equal(ev.headers.get('CDN-Cache-Control'), 'max-age=3600', 'the cache policy of the app stays');
  assert.equal(calls[0]?.headers['Cookie'], undefined, 'the visitor cookies never go to the API');
  const plain = requestEvent('https://x/');
  await exponentialQuery(plain.ev, client, PAGE, { alias: 'a' }, { prefix: 's_' });
  assert.equal(plain.ev.headers.get('X-Exponential-Cache-Tags'), 's_ez-all s_c1 s_l2');
  const priv = requestEvent('https://x/');
  priv.ev.headers.set('Cache-Control', 'private');
  await exponentialQuery(priv.ev, client, PAGE, { alias: 'a' });
  assert.equal(priv.ev.headers.get('X-Exponential-Cache-Tags'), null);
});

test('with the preview cookie: the draft, private, no tags, no CDN cache headers', async () => {
  const { client, calls } = siteClient();
  const { ev } = requestEvent('https://x/news', {}, { exp_preview: 'tok-1' });
  ev.headers.set('Cache-Tag', 'old');
  ev.headers.set('Cache-Control', 'public, max-age=600');
  ev.headers.set('CDN-Cache-Control', 'max-age=3600');
  for (const name of ['Cloudflare-CDN-Cache-Control', 'Vercel-CDN-Cache-Control', 'Netlify-CDN-Cache-Control', 'Surrogate-Control', 'Edge-Control', 'X-Accel-Expires']) ev.headers.set(name, '600');
  const data = await exponentialQuery(ev, client, PAGE, { alias: 'news' }, { cdn: 'cloudflare', previewDocument: PREVIEW });
  assert.deepEqual(data, { node: { name: 'draft' } });
  assert.deepEqual(calls[0]?.variables, { alias: 'news', token: 'tok-1' });
  assert.equal(ev.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(ev.headers.get('Cache-Tag'), null);
  assert.equal(ev.headers.get('CDN-Cache-Control'), null);
  for (const name of ['Cloudflare-CDN-Cache-Control', 'Vercel-CDN-Cache-Control', 'Netlify-CDN-Cache-Control', 'Surrogate-Control', 'Edge-Control', 'X-Accel-Expires']) {
    assert.equal(ev.headers.get(name), null, name);
  }
  assert.equal(ev.headers.get('Vary'), 'Cookie');
  // the Cookie header is read when the event has no cookie store; a malformed token runs the live document
  const raw: RequestEventLike = { request: new Request('https://x/', { headers: { Cookie: 'exp_preview=<bad>' } }), headers: new Headers() };
  await exponentialQuery(raw, client, PAGE, { alias: 'x' }, { previewDocument: PREVIEW });
  assert.equal(raw.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(calls.at(-1)?.query, PAGE);
});

test('too many tags: no tag header, no CDN cache header, no-store for the rest of the page', async () => {
  const { client } = siteClient(Array.from({ length: 3000 }, (_, i) => `c${i}`).join(' '));
  const { ev } = requestEvent('https://x/');
  ev.headers.set('Cache-Control', 'public, max-age=600');
  ev.headers.set('CDN-Cache-Control', 'max-age=3600');
  await exponentialQuery(ev, client, PAGE, { alias: 'a' }, { cdn: 'cloudflare' });
  assert.equal(ev.headers.get('Cache-Tag'), null);
  assert.equal(ev.headers.get('Cache-Control'), 'no-store');
  assert.equal(ev.headers.get('CDN-Cache-Control'), null);
  await exponentialQuery(ev, siteClient('c1').client, PAGE, { alias: 'b' }, { cdn: 'cloudflare' });
  assert.equal(ev.headers.get('Cache-Tag'), null, 'a later loader does not tag an overflowed page');
  assert.equal(ev.headers.get('Cache-Control'), 'no-store');
  const optIn = requestEvent('https://x/');
  await exponentialQuery(optIn.ev, client, PAGE, { alias: 'a' }, { cdn: 'cloudflare', overflowCacheControl: 'public, max-age=15' });
  assert.equal(optIn.ev.headers.get('Cache-Control'), 'public, max-age=15');
});

test('loaders in parallel keep each other\'s tags; a page that sets a cookie is private', async () => {
  const slow = createClient({
    url: 'https://cms.example.com',
    retry: false,
    fetch: async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(JSON.stringify({ data: {} }), { headers: { 'Content-Type': 'application/json', 'X-Exponential-Cache-Tags': 'ez-all c1' } });
    },
  });
  const fast = siteClient('ez-all c2');
  const { ev } = requestEvent('https://x/');
  await Promise.all([exponentialQuery(ev, slow, PAGE, { alias: 'a' }, { cdn: 'cloudflare' }), exponentialQuery(ev, fast.client, PAGE, { alias: 'b' }, { cdn: 'cloudflare' })]);
  assert.deepEqual((ev.headers.get('Cache-Tag') ?? '').split(',').sort(), ['c1', 'c2', 'ez-all']);
  const cookie = requestEvent('https://x/');
  cookie.ev.headers.append('Set-Cookie', 'cart=1');
  cookie.ev.headers.set('CDN-Cache-Control', 'max-age=60');
  await exponentialQuery(cookie.ev, fast.client, PAGE, { alias: 'b' }, { cdn: 'cloudflare' });
  assert.equal(cookie.ev.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(cookie.ev.headers.get('Cache-Tag'), null);
  assert.equal(cookie.ev.headers.get('CDN-Cache-Control'), null);
});

test('onPostWebhook: signature, method, limit', async () => {
  const dropped: string[] = [];
  const onPost = onPostWebhook({ secret: 's', invalidate: (tags) => void dropped.push(...tags), limitBytes: 500 });
  const body = JSON.stringify({ data: { contentEvent: { id: '1', time: 't', event: 'publish', objectId: 3 } }, extensions: {} });
  const ts = String(Math.floor(Date.now() / 1000));
  const post = async (b: string, secret: string) =>
    requestEvent('https://x/api/revalidate', { method: 'POST', body: b, headers: { 'X-Exponential-Timestamp': ts, 'X-Exponential-Signature': await signWebhook(secret, ts, b) } });
  const ok = await post(body, 's');
  await onPost(ok.ev);
  assert.equal(ok.sent[0]?.status, 204);
  assert.deepEqual(dropped, ['c3', 'dq'], 'a publish also purges search answers (dq)');
  const forged = await post(body, 'x');
  await onPost(forged.ev);
  assert.equal(forged.sent[0]?.status, 401);
  const get = requestEvent('https://x/api/revalidate');
  await onPost(get.ev);
  assert.equal(get.sent[0]?.status, 405);
  assert.equal(get.sent[0]?.headers.get('Allow'), 'POST');
  for (const bad of [Number.NaN, 0, -1]) {
    assert.throws(() => onPostWebhook({ secret: 's', invalidate: () => undefined, limitBytes: bad }), TypeError);
  }
  const big = await post('x'.repeat(600), 's');
  await onPost(big.ev);
  assert.equal(big.sent[0]?.status, 413);
  const used = await post(body, 's');
  await used.ev.request.text();
  await onPost(used.ev);
  assert.equal(used.sent[0]?.status, 500);
});

test('onGetPreview and onGetPreviewExit', async () => {
  const client = { request: async <T>(_d: string, v?: Record<string, unknown>) => ({ preview: v?.['token'] === 'good' ? { id: 1 } : null }) as T };
  const onGet = onGetPreview({ client });
  const ok = requestEvent('https://www.example.com/api/preview?token=good&to=/a');
  await onGet(ok.ev);
  assert.equal(ok.sent[0]?.status, 307);
  assert.equal(ok.sent[0]?.headers.get('Location'), '/a');
  assert.match(ok.sent[0]?.headers.get('Set-Cookie') ?? '', /HttpOnly; SameSite=Lax; Max-Age=600; Secure$/);
  const evil = requestEvent('https://www.example.com/api/preview?token=good&to=//evil.example');
  await onGet(evil.ev);
  assert.equal(evil.sent[0]?.headers.get('Location'), '/');
  const bad = requestEvent('https://www.example.com/api/preview?token=nope');
  await onGet(bad.ev);
  assert.equal(bad.sent[0]?.status, 401);
  const exit = requestEvent('https://www.example.com/api/preview/exit');
  await onGetPreviewExit()(exit.ev);
  assert.match(exit.sent[0]?.headers.get('Set-Cookie') ?? '', /Max-Age=0/);
});
