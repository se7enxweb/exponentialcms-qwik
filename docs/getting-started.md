# Getting started

**What this is.** A guided first hour with `@exponentialcms/qwik`: a Qwik City app that reads its pages from
Exponential, tags them for the CDN, shows drafts to editors and purges the CDN when content changes. **When to use
it.** You have a Qwik City app (or are starting one) and an Exponential 6 site with the GraphQL API switched on.

Quick example, a catch-all page in three lines of Exponential code:

```tsx
// src/routes/[...path]/index.tsx
import { component$ } from '@builder.io/qwik';
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';
import { client } from '~/lib/exponential';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
export const usePage = routeLoader$((ev) =>
  exponentialQuery<{ node: { name: string } | null }>(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { cdn: 'cloudflare' }),
);
export default component$(() => <h1>{usePage().value.node?.name}</h1>);
```

## What you need

| You need | Why |
|---|---|
| Node.js 20 or later | the package and `@exponentialcms/client` use the standard `fetch` and Web Crypto |
| a Qwik City app (Qwik 1.x) | the loaders and route handlers |
| an Exponential 6 site, GraphQL API on in a siteaccess | `./console exp:graphql:enable --siteaccess=site --apply` on the server |
| for previews and revalidation: a webhook end point on the server and editors who can create preview tokens | see [exponential-background.md](exponential-background.md) |

## Step 1: install

```bash
npm install @exponentialcms/client @exponentialcms/qwik
```

`@exponentialcms/client` is a peer: you create the client, this package uses it. Other package managers:
[installation.md](installation.md).

## Step 2: one client, in server code

```ts
// src/lib/exponential.ts
import { createClient } from '@exponentialcms/client';

export const client = createClient({
  url: process.env['EXPONENTIAL_URL'] ?? 'https://cms.example.com',
  siteaccess: 'site',
});
```

Import it only from server code: `routeLoader$`, `routeAction$`, `server$`, `onGet`, `onPost`, `onRequest`. Qwik never
ships those to the browser, so a key in this client never leaves the server. Pages that a CDN caches should use an
anonymous client (no `auth`): a cached page must show what every visitor may see.

## Step 3: the page loader

`exponentialQuery(ev, client, document, variables, options)` runs the query and returns its data. On the way it writes
the purge tags of the answer into the CDN's tag header of the response (`Cache-Tag` for Cloudflare):

```tsx
// src/routes/[...path]/index.tsx
import { component$ } from '@builder.io/qwik';
import { routeLoader$, type RequestHandler } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';
import { client } from '~/lib/exponential';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name ... on ng_article { intro { html } } } }';
type Page = { node: { name: string; intro?: { html: string } } | null };

export const onGet: RequestHandler = ({ cacheControl }) => {
  cacheControl({ public: true, maxAge: 60, sMaxAge: 3600 });
};

export const usePage = routeLoader$(async (ev) => {
  const data = await exponentialQuery<Page>(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { cdn: 'cloudflare' });
  if (!data.node) throw ev.error(404, 'not found');
  return data;
});

export default component$(() => {
  const page = usePage();
  return <article><h1>{page.value.node?.name}</h1></article>;
});
```

- Set the cache policy in `onGet` (it runs before the loaders).
- `ev.error(404, ...)` for a node that is not there, or that the visitor may not read (both answer `null`).
- More loaders on the same page (a menu, a footer) add their tags to the same header: [loaders.md](loaders.md).

## Step 4: purge the CDN when content changes

```ts
// src/routes/api/revalidate/index.ts
import { onPostWebhook } from '@exponentialcms/qwik';

export const onPost = onPostWebhook({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: (tags) => cdn.purgeTags(tags),
});
```

On the server, point a webhook at it (the second command prints the signing secret once):

```bash
./console exp:graphql:webhooks --add=front --url=https://www.example.com/api/revalidate --events=publish,update,move,hide,reveal,trash,delete,clear
./console exp:graphql:webhooks --add=front --url=https://www.example.com/api/revalidate --events=publish,update,move,hide,reveal,trash,delete,clear --apply
```

Details: [webhooks.md](webhooks.md).

## Step 5: show drafts to editors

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

and give the loader a `previewDocument`:

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW = 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }';

export const usePage = routeLoader$((ev) =>
  exponentialQuery(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { cdn: 'cloudflare', previewDocument: PREVIEW }),
);
```

An editor opens `/api/preview?token=<token>&to=/news`; from then on the page shows the draft and is private. Details:
[previews.md](previews.md).

## Where next

| You want to | Read |
|---|---|
| every option | [configuration.md](configuration.md) |
| how tags, private pages and overflow work | [caching.md](caching.md) |
| SSG, SSR and the edge adapters | [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md) |
| tests without a site | [testing.md](testing.md) |
| copy-paste programs | [examples/](../examples/README.md) |
