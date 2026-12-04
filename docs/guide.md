# Guide: Exponential with Qwik City

## Setup

One client per site and siteaccess, imported only from server code (`routeLoader$`, `routeAction$`, `server$`,
`onGet`/`onPost`):

```ts
import { createClient } from '@exponentialcms/client';
export const client = createClient({ url: process.env.EXPONENTIAL_URL!, siteaccess: 'site' });
```

Pages that a CDN caches should be rendered with an anonymous client.

## Queries in routeLoader$

```ts
export const usePage = routeLoader$(async (ev) => {
  const data = await exponentialQuery(ev, client, PAGE, { alias: ev.params.path }, { cdn: 'cloudflare' });
  if (!data.node) throw ev.error(404, 'not found');
  return data;
});
```

- The purge tags of every answer are written to `ev.headers` in the tag header of the CDN (`cdn`: `exponential` by
  default, `cloudflare`, `fastly`, `netlify`, `akamai`), joined with the tags of loaders that ran before.
- `prefix` separates several sites in one CDN zone.
- A page whose Cache-Control is already private or no-store gets no tags.
- Too many tags for one header: no tag header, `Cache-Control: public, max-age=60` (`fallbackMaxAge`), and the CDN
  cache headers are removed, since a purge could not reach the page.

Set the cache policy of the page in `onGet` or `onRequest` (`cacheControl(...)`); they run before the loaders, so a
draft can still be made private.

## Previews

1. An editor opens `/api/preview?token=<token>&to=/news/a`; the token comes from the mutation `createPreviewToken`
   (`@exponentialcms/write`).
2. `onGetPreview({ client })` checks the token with the site, keeps it in an `HttpOnly; SameSite=Lax` cookie
   (`exp_preview`, 10 minutes, `Secure` on https) and redirects to `/news/a`; anything that is not a path of this site
   goes to `/`.
3. While the cookie is there, `exponentialQuery` runs `previewDocument` with the variables plus `token` (a GraphQL
   variable) and makes the page `private, no-store` without tags or `CDN-Cache-Control`.
4. `onGetPreviewExit()` drops the cookie.

The preview cookie is read through `ev.cookie` and, without it, from the Cookie header of the request. Options of
`onGetPreview`: `maxAgeSeconds`, `cookieName`, `path`, `secure`; use the same `previewCookie` in `exponentialQuery`.

## Revalidation via webhooks

In the admin of Exponential, add a webhook end point with `Payload=event` pointing to `/api/revalidate`.

```ts
export const onPost = onPostWebhook({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!, invalidate: (tags) => cdn.purgeTags(tags) });
```

The handler reads the body raw (1 MB by default, `limitBytes`; 413 beyond), checks signature and timestamp (401),
drops a repeated delivery, calls `invalidate` with the tags of the event and sends 204. An error of `invalidate` is
thrown, so Qwik answers 500 and Exponential sends the event again. Purge functions for Cloudflare and Netlify are in
`@exponentialcms/edge`.

## Troubleshooting

- **The page is not tagged.** The query ran in a component (`useResource$`) instead of a loader or a route handler;
  only the request event can set response headers.
- **500 "the request body was read before the webhook handler".** A middleware called `parseBody()` for this route.
- **Every webhook answers 401.** Wrong secret, or the server clock is off by more than 5 minutes.
