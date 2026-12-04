# Performance

**What this is.** What a page costs with `@exponentialcms/qwik` and how to make it cheap: CDN caching, fewer and
smaller queries, parallel loaders. **When to use it.** Pages are slow, or the CMS is busy.

Quick example, the biggest win: let the CDN answer.

```ts
import type { RequestHandler } from '@builder.io/qwik-city';

export const onGet: RequestHandler = ({ cacheControl }) => {
  cacheControl({ public: true, maxAge: 60, sMaxAge: 86_400, staleWhileRevalidate: 300 });
};
```

## Where time goes

| Step | Cost |
|---|---|
| the package's own work | microseconds: a cookie read, header merges |
| one ad-hoc query on the site | tens of milliseconds (about 50 ms for a list of 50 articles with relations, measured on the server) |
| a page answered by the CDN | nothing on your server or the CMS |

## Checklist

1. **Cache at the CDN** with a long `sMaxAge` and tag purges ([caching.md](caching.md)).
2. **One query per loader, few loaders per page.** Loaders run in parallel; each is one request to the CMS.
3. **Ask only for what you render.** Leave out `totalCount` unless you show it; keep list `limit`s small.
4. **Image variations by alias**, only the sizes you use.
5. **Reuse one client** per process; do not create clients in loaders (except per-visitor ones).
6. **Rate limits:** anonymous queries from your server share one per-address budget at the CMS (120 per minute by
   default). The CDN keeps you far below it; without a CDN, use a key for the server or ask for a higher limit.
7. **Webhooks:** keep `invalidate` fast; it holds the webhook request open. Queue slow work.

## Measuring

`createClient({ middleware: [{ onResponse: ({ durationMs, request }) => ... }] })` logs the duration of every query;
the CDN's cache-status header (`cf-cache-status`, `x-cache`) shows hits.
