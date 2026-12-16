# Webhooks (deep dive)

**What this is.** The `onPost` webhook route of `@exponentialcms/qwik`: set-up on the server, what the handler does,
every answer, purging a CDN, and running it on several servers. **When to use it.** Purging the CDN (or any cache)
when content changes.

Quick example:

```ts
// src/routes/api/revalidate/index.ts
import { onPostWebhook } from '@exponentialcms/qwik';

export const onPost = onPostWebhook({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: (tags) => cdn.purgeTags(tags),
});
```

## On the server

```bash
./console exp:graphql:webhooks --add=front --url=https://www.example.com/api/revalidate \
    --events=publish,update,move,hide,reveal,trash,delete,clear --apply
./console exp:graphql:webhooks --test=front --apply
```

The first command prints the signing secret **once**: put it in your hosting platform's secrets as
`EXPONENTIAL_WEBHOOK_SECRET`. The end point must send `Payload=event` (the default).

## What the handler does

| Step | Answer on failure |
|---|---|
| method is `POST` | 405, `Allow: POST` |
| the body was not read before (a middleware's `parseBody()`) | 500 "the request body was read before the webhook handler" |
| read the raw body, at most `limitBytes` | 413 |
| verify `X-Exponential-Signature` (HMAC-SHA-256 of `<timestamp>.<body>`) and the timestamp (within 300 s) | 401 with `missing`, `stale_timestamp` or `bad_signature` |
| parse the event | 400 |
| a delivery id seen before in this process | 200 `duplicate` |
| `invalidate(tags, event)`, then `onEvent` | an error there: Qwik answers 500 and Exponential retries |
| done | 204 |

The tags of an event (the client's `tagsForEvent()`): the server's own `purgeTags` when the event carries them, and from
the ids `c<object>`, `l<node>`, `pl<parent>`, `l<parent>` and `p<parent>` (old and new parent of a move), `p<node>` for
every node of its paths, and `dq` (search answers) for every kind that changes content; a `clear` purges `ez-all`, a
`ping` nothing; an event that names nothing purges `ez-all`.

## Purging a CDN

`invalidate` gets the tags with `tagPrefix` in front. Use the purge-by-tag API of your CDN:

```ts
import { onPostWebhook } from '@exponentialcms/qwik';

export const onPost = onPostWebhook({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: async (tags) => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${process.env['CF_ZONE'] ?? ''}/purge_cache`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env['CF_TOKEN'] ?? ''}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags }),
    });
    if (!response.ok) throw new Error(`purge failed: ${response.status}`); // 500: Exponential retries
  },
});
```

`@exponentialcms/edge` has ready purge functions for Cloudflare and Netlify.

## Middleware and the body

The signature covers the exact bytes. If a middleware (`onRequest` in a layout) reads the body of this route
(`parseBody()`, `request.json()`), the handler cannot verify it and answers 500. Exclude `/api/revalidate` from such
middleware.

## Several servers

Duplicate deliveries are remembered per process. With several instances, a retried delivery can reach another one and
purge again; purging twice is harmless. For side effects that must run once, de-duplicate by `event.id` in shared
storage inside `invalidate`.

## Edge adapters

The handler uses only `Request`, `Response` and Web Crypto, so it runs on Node, Vercel Edge, Netlify Edge,
Cloudflare Pages and Deno. Where `process.env` does not exist, build the handler inside `onPost` from `ev.env`:

```ts
import type { RequestHandler } from '@builder.io/qwik-city';
import { onPostWebhook } from '@exponentialcms/qwik';

export const onPost: RequestHandler = (ev) =>
  onPostWebhook({ secret: ev.env.get('EXPONENTIAL_WEBHOOK_SECRET') ?? '', invalidate: (tags) => cdn.purgeTags(tags) })(ev);
```

Building it per request also builds a new duplicate memory per request; that is fine for purging.
