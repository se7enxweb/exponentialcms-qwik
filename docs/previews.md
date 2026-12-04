# Previews (deep dive)

**What this is.** How editors see drafts in a Qwik City front end: the token, the two routes, the loader option, the
cookie, private pages and the failure cases. **When to use it.** Setting up previews, or debugging one.

Quick example, the three pieces:

```ts
// src/routes/api/preview/index.ts
import { onGetPreview } from '@exponentialcms/qwik';
export const onGet = onGetPreview({ client });
```

```ts
// src/routes/api/preview/exit/index.ts
import { onGetPreviewExit } from '@exponentialcms/qwik';
export const onGet = onGetPreviewExit();
```

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW = 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }';
export const usePage = routeLoader$((ev) =>
  exponentialQuery(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { previewDocument: PREVIEW }),
);
```

## The flow

1. An editor (or an admin plugin) creates a token on the site: the mutation `createPreviewToken(id, version,
   language, ttl)`; `@exponentialcms/write` has a typed call. Lifetime `PreviewTokenTtl` (3600 s by default).
2. The editor opens `https://www.example.com/api/preview?token=<token>&to=/news`.
3. `onGetPreview` asks the site `preview(token:)`. Valid: it sets `exp_preview=<token>; HttpOnly; SameSite=Lax;
   Max-Age=600` (plus `Secure` on https) and redirects (307) to `/news`.
4. On every page, `exponentialQuery` sees the cookie, makes the page private and runs `previewDocument` with the token.
5. `/api/preview/exit?to=/news` drops the cookie.

## Answers of `onGetPreview`

| Status | When |
|---|---|
| 307 | valid token: cookie set, redirect to `to` (only a path of this site; anything else goes to `/`) |
| 400 | no token, or not well-formed |
| 401 | the site refused the token (expired, changed, or the site's secret key rotated) |
| 405 | not `GET` or `HEAD` |
| 503 | the site could not be asked (network, 5xx, rate limit) |

Every answer is `Cache-Control: no-store`.

## Private pages

With the cookie, the page gets `Cache-Control: private, no-store`, loses its tag header and every CDN cache header
(`CDN-Cache-Control`, `Cloudflare-CDN-Cache-Control`, `Vercel-CDN-Cache-Control`, `Netlify-CDN-Cache-Control`,
`Surrogate-Control`, `Edge-Control`, `X-Accel-Expires`) and gets `Vary: Cookie`, even when `onGet` set a public
policy. That holds for **any** value of the cookie.

## Settings that must match

| Where | Option | Must equal |
|---|---|---|
| `onGetPreview` | `cookieName` | `previewCookie` of every `exponentialQuery`, `cookieName` of `onGetPreviewExit` |
| `onGetPreview` | `path` | `path` of `onGetPreviewExit` |

## Hardening

- **Shared parent domain:** name the cookie `__Host-exp_preview` everywhere, so a sibling subdomain cannot plant one.
- **TLS ends at a proxy:** `onGetPreview({ client, secure: true })`.
- The token goes to the API only as a GraphQL variable, and only when it is well-formed.
- The preview check needs no credentials: use an anonymous client for it.

## When the token expires during a session

The cookie lives `maxAgeSeconds` (10 minutes); the token may expire earlier. Then `previewDocument` answers a GraphQL
error (`FORBIDDEN`) and `exponentialQuery` throws it. Catch it in the loader and point the editor to the exit route:

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { ExponentialGraphQLError } from '@exponentialcms/client';
import { exponentialQuery } from '@exponentialcms/qwik';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW = 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }';

export const usePage = routeLoader$(async (ev) => {
  try {
    return await exponentialQuery(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { previewDocument: PREVIEW });
  } catch (error) {
    if (error instanceof ExponentialGraphQLError && error.hasCode('FORBIDDEN')) throw ev.redirect(302, `/api/preview/exit?to=/${ev.params['path'] ?? ''}`);
    throw error;
  }
});
```
