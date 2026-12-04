# Testing

**What this is.** How to test loaders and routes that use `@exponentialcms/qwik` without Qwik's dev server or a
site: a request event stand-in, a mock fetch for the client, and what to assert. **When to use it.** Unit tests and CI.

Quick example:

```ts
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialQuery, type RequestEventLike } from '@exponentialcms/qwik';

const testClient = createClient({
  url: 'https://cms.test',
  fetch: async () => new Response(JSON.stringify({ data: { node: { name: 'News' } } }), {
    headers: { 'Content-Type': 'application/json', 'X-Exponential-Cache-Tags': 'ez-all c58' },
  }),
});
const ev: RequestEventLike = { request: new Request('https://www.example.com/news'), headers: new Headers() };
const data = await exponentialQuery(ev, testClient, '{ node(urlAlias: "news") { name } }', undefined, { cdn: 'cloudflare' });
assert.deepEqual(data, { node: { name: 'News' } });
assert.equal(ev.headers.get('Cache-Tag'), 'ez-all,c58');
```

## Why it is easy

The types are structural. A loader's event needs only `request` and `headers` (and `cookie` for previews); a route's
event needs `request` and `send`. Build them by hand, as `examples/_mock/qwik.ts` does:

| Stand-in field | For |
|---|---|
| `request` | every function |
| `headers` | `exponentialQuery` writes tags or private headers here |
| `cookie.get(name)` | the preview cookie (or put it into the request's `Cookie` header) |
| `params` | your loader's own code |
| `send(response)` | the route handlers; collect the responses and assert their status and headers |

## The client side

Give the client a `fetch` that answers like the server: the mock site of the examples
(`examples/_mock/site.ts`, from `@exponentialcms/client`) answers by operation name, sends real headers (cache tags,
request id, schema hash) and records requests. Use `retry: false` to see failures at once.

## What to assert

- the tag header after each loader, and its merge across loaders;
- `Cache-Control: private, no-store`, no tag header and `Vary: Cookie` with a preview cookie;
- that the preview document received `token`;
- the status of each route answer (204, 200, 401, 405, 413, 500 for the webhook; 307, 400, 401, 503 for previews);
- that visitor cookies never reach the API (`requests[n].headers.get('Cookie')` is `null`).

Signed webhook requests for tests: `signWebhook(secret, timestamp, body)` from `@exponentialcms/client` (example 05).

## End to end

A Qwik City dev server with the real adapter and a test site (never production) catches what stand-ins cannot: that
Qwik passes the headers to the response, and that your CDN reads the tag header. The repository's `live.yml` workflow
runs a daily smoke test against an Exponential 6 site.
