# Caching

**What this is.** How pages of a Qwik City app are cached by a CDN and purged by Exponential's events with this
package: the tag headers, the rules that keep private pages private, overflow, prefixes, and what to cache where.
**When to use it.** Before putting a CDN in front of your pages.

Quick example, a public page cached for an hour at the CDN and purged by tag:

```ts
import type { RequestHandler } from '@builder.io/qwik-city';

export const onGet: RequestHandler = ({ cacheControl }) => {
  cacheControl({ public: true, maxAge: 60, sMaxAge: 3600, staleWhileRevalidate: 60 });
};
// + exponentialQuery(ev, client, PAGE, vars, { cdn: 'cloudflare' }) in the loaders
// + onPostWebhook({ secret, invalidate: (tags) => cdn.purgeTags(tags) }) at /api/revalidate
```

## The loop

1. `onGet` sets the page's `Cache-Control`.
2. Each loader's `exponentialQuery` adds the purge tags of its answer to the CDN tag header of the page.
3. The CDN keeps the page, keyed by its address, labeled with the tags.
4. An editor publishes; Exponential sends a webhook; `onPostWebhook` hands the event's tags to `invalidate`.
5. `invalidate` purges those tags at the CDN; only pages that show the changed content are dropped.

## Tag headers

| `cdn` | Header | Separator |
|---|---|---|
| `exponential` (default) | `X-Exponential-Cache-Tags` | space |
| `cloudflare` | `Cache-Tag` | `,` |
| `fastly` | `Surrogate-Key` | space |
| `netlify` | `Netlify-Cache-Tag` | `,` |
| `akamai` | `Edge-Cache-Tag` | `,` |

Tags are the server's: `ez-all`, `c<object>`, `ct<class>`, `s<section>`, `l<node>`, `pl<parent>`, `p<path node>`,
`dq` (a search). Full table: [exponential-background.md](exponential-background.md#cache-tags).

## The rules

`exponentialQuery` writes tags through the client's `applyCacheTags`, which never makes a page more public than it is:

| The page | Tags written? | Also |
|---|---|---|
| public, or no `Cache-Control` | yes, merged | |
| `private` or `no-store` | no | every CDN cache header removed |
| sets a cookie (`Set-Cookie` in `ev.headers`) | no | made private (`private, no-store`, `Vary: Cookie`) |
| preview cookie present | no | made private, before and after the query |
| tags over 16 000 characters | no | `no-store` (or `overflowCacheControl`) and no CDN cache header, for the rest of the page |

Tags are never cut: a header the CDN reads only in part would make purges miss the page.

## Prefixes

Several sites in one CDN zone: give each a `prefix` in its loaders and the same `tagPrefix` in its webhook route.
`blog-c312` then purges only the blog's page about object 312.

## What the server caches

Persisted queries are answered from Exponential's own response cache in about a millisecond; `exponentialQuery` runs
`execute()`, which sends the query text and is not cached there. For pages behind a CDN that hardly matters (the CDN
answers); for uncached pages, consider the client's `persisted()` in a loader and `applyCacheTags` yourself.

## Pages that a tag cannot reach

A page that shows search results (`dq`) or content chosen by something an event does not name (a random teaser) is not
purged precisely. Search answers are covered by `dq`, which every content event purges; for the rest give such pages a
short `sMaxAge`.

## Always a fallback lifetime

A missed webhook must not mean a stale page forever: keep `sMaxAge` finite (an hour, a day) even with tag purging.
