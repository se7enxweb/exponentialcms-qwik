# Loaders (deep dive)

**What this is.** Everything about `exponentialQuery()` in `routeLoader$`, `onGet` and `server$`: what it reads and
writes, how several loaders share one page, the order of Qwik City's handlers, typing, and the limits. **When to use
it.** Writing the loaders of real pages.

Quick example, a page with two loaders that both tag it:

```tsx
import { component$ } from '@builder.io/qwik';
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const MENU = '{ children(parentId: 2) { nodes { name url } } }';

export const usePage = routeLoader$((ev) => exponentialQuery<{ node: { name: string } | null }>(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { cdn: 'cloudflare' }));
export const useMenu = routeLoader$((ev) => exponentialQuery<{ children: { nodes: { name: string; url: string | null }[] } }>(ev, client, MENU, undefined, { cdn: 'cloudflare' }));

export default component$(() => {
  const page = usePage();
  const menu = useMenu();
  return <main><nav>{menu.value.children.nodes.map((n) => <a href={n.url ?? '#'}>{n.name}</a>)}</nav><h1>{page.value.node?.name}</h1></main>;
});
```

## What it does, step by step

1. Reads the preview cookie (`previewCookie`, default `exp_preview`): first `ev.cookie.get(name)`, then the request's
   `Cookie` header.
2. **No cookie:** runs `client.execute(document, variables)`, then calls the client's `applyCacheTags(ev.headers,
   result.cacheTags, { cdn, prefix, overflowCacheControl })` and returns `result.data`.
3. **A cookie:** calls `makePrivate(ev.headers)`; runs `previewDocument` with `{ ...variables, token }` when it is set
   and the cookie is a well-formed token, else the normal document; calls `makePrivate` again (a loader that ran in
   between must not have made the page public); returns the data. No tags are written.

It never sends the visitor's cookies or headers to the API, and it does not catch errors.

## Several loaders on one page

Qwik City runs the loaders of a route (and of its layouts) in parallel; they all get the same `ev.headers`.
`applyCacheTags` **merges** with the tags already in the header, so the page ends with the union of every loader's
tags, in whatever order they finished. Use the same `cdn` (and `prefix`) in every loader of a page: two CDNs mean two
headers, each with part of the tags.

## Order of handlers

| Runs | Typical use | Effect on this package |
|---|---|---|
| `onRequest`, `onGet` (layouts first, then the route) | `cacheControl(...)`, redirects | sets the policy `applyCacheTags` reads |
| `routeLoader$`s | `exponentialQuery()` | writes the tags (or makes the page private) |
| the component render | `useX().value` | reads data; cannot change headers |

Set the cache policy **before** the loaders. A policy set later (it cannot be, in Qwik City) would not be checked.

## Typing

`exponentialQuery<TData, TVariables>` takes the client's `TypedDocument`, so a typed document types the result:

```ts
import { gql } from '@exponentialcms/client';
import { exponentialQuery, type RequestEventLike } from '@exponentialcms/qwik';

const Page = gql<{ node: { name: string } | null }, { alias: string }>`
  query Page($alias: String!) { node(urlAlias: $alias) { name } }
`;
declare const ev: RequestEventLike;
const data = await exponentialQuery(ev, client, Page, { alias: 'news' }); // data.node?.name: string | undefined
```

The preview document is a plain string: write it so it answers the **same shape** as the normal one (alias the
`preview` field as `node`), since the loader returns either.

## In `onGet` and `server$`

`onGet` gets the same event, so `exponentialQuery(ev, ...)` works there (for example for a JSON route). In `server$`,
`this` is the request event:

```ts
import { server$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';

export const search = server$(async function (text: string) {
  return exponentialQuery(this, client, 'query ($text: String) { search(text: $text, limit: 10) { totalCount } }', { text });
});
```

A `server$` call is its own request: tags written there go to that response, not to the page.

## Not found, forbidden, failed

| The site answers | `exponentialQuery` | Do |
|---|---|---|
| `node: null` | returns it | `throw ev.error(404, ...)` |
| a GraphQL error (an expired preview token: `FORBIDDEN`) | throws `ExponentialGraphQLError` | catch; offer `/api/preview/exit` |
| network, timeout, 5xx | throws `ExponentialError` (after the client's retries) | catch; `throw ev.error(503, ...)` |

See [errors-and-retries.md](errors-and-retries.md) and example 07.

## Limits

- **No cancelling.** The query gets no `AbortSignal`, so a visitor who leaves does not stop it; it ends at the
  client's `timeoutMs`.
- **No status awareness.** Tags are written as for a 200: a loader that then throws `ev.error(404)` leaves tags on the
  404 page. Pages that 404 are cheap to purge; if it matters, set `Cache-Control: no-store` before throwing.
- **Any cookie value means preview.** Even an empty or malformed value makes the page private, so a stale cookie keeps
  a visitor out of the CDN until it expires (`maxAgeSeconds`) or `/api/preview/exit` drops it.
