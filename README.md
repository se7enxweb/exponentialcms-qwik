# @exponentialcms/qwik

[![CI](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md) ![npm: not published yet](https://img.shields.io/badge/npm-not%20published%20yet-lightgrey)

[Exponential CMS](https://github.com/se7enxweb/exponential) integration for **Qwik City**: queries in `routeLoader$`
that tag the page for the CDN and keep drafts private, the webhook end point as `onPost`, and the draft preview
routes as `onGet`. TypeScript, ESM and CommonJS, no runtime dependencies (`@exponentialcms/client` is a peer). The
types are structural (a `RequestEvent` fits), so Qwik is not a dependency.

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/client` ^1.0.0.

> New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md) runs Exponential 6 in a container and puts a typed query on a page.

```sh
npm install @exponentialcms/client @exponentialcms/qwik
```

## Pages

```tsx
// src/lib/exponential.ts
// (server code only)
import { createClient } from '@exponentialcms/client';
export const client = createClient({ url: process.env['EXPONENTIAL_URL'] ?? 'https://cms.example.com', siteaccess: 'site' });

// src/routes/[...path]/index.tsx
import { component$ } from '@builder.io/qwik';
import { routeLoader$, type RequestHandler } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';
import { client } from '~/lib/exponential';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
// alias the preview field as `node`, so the component reads the same shape for drafts
const PREVIEW = 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }';

export const onGet: RequestHandler = ({ cacheControl }) => {
  cacheControl({ public: true, maxAge: 60, sMaxAge: 3600 });
};

export const usePage = routeLoader$((ev) =>
  exponentialQuery<{ node: { name: string } | null }>(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { cdn: 'cloudflare', previewDocument: PREVIEW }),
);

export default component$(() => <h1>{usePage().value.node?.name}</h1>);
```

The page gets `Cache-Tag: ez-all,c312,l868` (several loaders join their tags). With the preview cookie, the loader
reads the draft and the page gets `Cache-Control: private, no-store`, no tag header, no CDN cache header and
`Vary: Cookie`, even when `onGet` set a public policy.

## Webhook and previews

```ts
// src/routes/api/revalidate/index.ts
import { onPostWebhook } from '@exponentialcms/qwik';
export const onPost = onPostWebhook({ secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me', invalidate: (tags) => cdn.purgeTags(tags) });

// src/routes/api/preview/index.ts
// GET /api/preview?token=<preview token>&to=/news/a
import { onGetPreview } from '@exponentialcms/qwik';
export const onGet = onGetPreview({ client });

// src/routes/api/preview/exit/index.ts
import { onGetPreviewExit } from '@exponentialcms/qwik';
export const onGet = onGetPreviewExit();
```

## API

| Export | What it does |
| --- | --- |
| `exponentialQuery(ev, client, document, variables, options?)` | the data; tags the page (`cdn`, `prefix`), drafts with `previewDocument` and `private, no-store` |
| `onPostWebhook(options)` | onPost: raw body (1 MB, 413 beyond), signature, `invalidate(tags)`, `ev.send()` of the answer |
| `onGetPreview({ client })` | onGet of the preview route: token checked, HttpOnly cookie, redirect to a path of the site |
| `onGetPreviewExit()` | onGet that drops the preview cookie |

## Security notes

- **Drafts never reach a shared cache**: with the preview cookie the page is `private, no-store`, the tag header and
  every CDN cache header (`CDN-Cache-Control`, `Cloudflare-CDN-Cache-Control`, `Vercel-CDN-Cache-Control`,
  `Netlify-CDN-Cache-Control`, `Surrogate-Control`, `Edge-Control`, `X-Accel-Expires`) are removed, and `Vary: Cookie`
  is added (`makePrivate` of the client).
- The preview token goes to the API as a GraphQL variable, and only a well-formed token is used.
- Keep the client in server code (`routeLoader$`, `server$`, route handlers): an API key never belongs in a
  component that runs in the browser. The visitor's cookies are never sent to the API.
- The webhook body is read raw with a size limit, and the signature is checked before anything is purged.
- Tags are never cut: too many for one header give `no-store` (opt in to a short public max-age with
  `overflowCacheControl`).

## Features

- **Loaders that tag pages**: `exponentialQuery()` in `routeLoader$` returns the data and writes the purge tags of the
  answer into the CDN's tag header (Cloudflare, Fastly, Netlify, Akamai or Exponential's own), merged across parallel
  loaders, never on private or cookie-setting pages, and `no-store` when they do not fit into one header.
- **Drafts for editors**: with the preview cookie the loader reads `previewDocument` with the token and makes the
  page private; `onGetPreview()` and `onGetPreviewExit()` are the routes.
- **Revalidation**: `onPostWebhook()` verifies Exponential's signed webhooks over the raw body (size-limited),
  de-duplicates deliveries and hands the event's tags to your purge function.
- **Structural types**: nothing of Qwik is imported; any Qwik City request event fits, and tests need no Qwik.
- ESM and CommonJS, strict types, no runtime dependency besides the client peer.

## Compatibility

| | Supported | Tested in CI |
|---|---|---|
| Node.js | 20, 22, 24 | yes |
| Qwik City | 1.x (structural types) | no (a stand-in with the same fields is) |
| Adapters: Node, Vercel Edge, Netlify Edge, Cloudflare Pages, Deno, static | current | no (Web APIs only) |
| `@exponentialcms/client` | ^1.0.0 | yes (pinned commit) |
| Exponential | 6.0 and later, GraphQL API on | daily live job |

## Documentation

Start at **[docs/README.md](docs/README.md)** (reading paths for beginners, framework developers, operations and
maintainers): [getting started](docs/getting-started.md), [installation](docs/installation.md),
[configuration](docs/configuration.md), [API reference](docs/api-reference.md), [loaders](docs/loaders.md),
[previews](docs/previews.md), [webhooks](docs/webhooks.md), [caching](docs/caching.md),
[SSR, SSG and edge](docs/rendering-ssr-ssg-edge.md), [authentication](docs/authentication.md),
[errors](docs/errors-and-retries.md), [languages](docs/i18n.md), [testing](docs/testing.md),
[security](docs/security.md), [performance](docs/performance.md), [troubleshooting](docs/troubleshooting.md),
[FAQ](docs/faq.md), [upgrading](docs/upgrading.md), [maintainers](docs/maintainers.md), [glossary](docs/glossary.md),
[Exponential background](docs/exponential-background.md), the [one-page guide](docs/guide.md), and
[8 runnable examples](examples/README.md).

## Development

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run docs:check && npm run examples
```

## License

Available under the MIT License, the GNU Lesser General Public License v2.1 or later, or the GNU General Public
License v2.0 or later, at your choice: `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`.

Copyright (c) 2026 7x (se7enx.com); Copyright (C) Exponential Foundation and 7x. See [LICENSING.md](LICENSING.md)
and the license texts [LICENSE-MIT](LICENSE-MIT), [LICENSE-LGPL-2.1-or-later](LICENSE-LGPL-2.1-or-later) and
[LICENSE-GPL-2.0-or-later](LICENSE-GPL-2.0-or-later).
