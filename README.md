# @exponentialcms/qwik

[![CI](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md)

[Exponential CMS](https://github.com/se7enxweb/exponential) integration for **Qwik City**, for Qwik developers who
build a site on its GraphQL API: queries in `routeLoader$` that tag the page for the CDN and keep drafts private, the
webhook end point as `onPost`, the draft preview routes as `onGet`, and the `RichText` and `ExpImage` components.
TypeScript, ESM and CommonJS. The request event types are structural (a `RequestEvent` fits).

## Install

```bash
npm i @exponentialcms/qwik @exponentialcms/client @exponentialcms/richtext @builder.io/qwik
```

> Not on npm yet: until the first release, install from GitHub instead:
> `npm i github:se7enxweb/exponentialcms-qwik github:se7enxweb/exponentialcms-client github:se7enxweb/exponentialcms-richtext`.

Peer dependencies: `@exponentialcms/client` ^1.0.0, `@exponentialcms/richtext` ^1.0.0 and `@builder.io/qwik` ^1.0.0
(for the components; CI tests 1.20). Qwik City 1.x for the routes. Exponential 6.0 or later with the GraphQL API
switched on. More: [docs/installation.md](docs/installation.md).

New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md)
runs Exponential 6 in a container and puts a typed query on a page.

## Quick start

### Pages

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

### Webhook and previews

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

### Rich text and images

`RichText` and `ExpImage` are the Qwik form of the components of `@exponentialcms/react`. They are inline components
(plain functions that return JSX): use them inside your `component$`, with the data of a `routeLoader$`.

```tsx
import { component$ } from '@builder.io/qwik';
import type { ImageValueLike } from '@exponentialcms/client';
import { ExpImage, RichText } from '@exponentialcms/qwik';

export const Article = component$((props: { body: string | null; image: ImageValueLike | null }) => (
  <article>
    <ExpImage image={props.image} alias="i1200" srcSetAliases={['i480', 'i1200']} sizes="100vw" />
    <RichText xml={props.body} headingOffset={1} resolveLink={(l) => (l.nodeId ? `/node/${l.nodeId}` : undefined)} />
  </article>
));
```

## Features

- **Loaders that tag pages**: `exponentialQuery()` in `routeLoader$` returns the data and writes the purge tags of the
  answer into the CDN's tag header (Cloudflare, Fastly, Netlify, Akamai or Exponential's own), merged across parallel
  loaders, never on private or cookie-setting pages, and `no-store` when they do not fit into one header.
- **Drafts for editors**: with the preview cookie the loader reads `previewDocument` with the token and makes the
  page private; `onGetPreview()` and `onGetPreviewExit()` are the routes.
- **Revalidation**: `onPostWebhook()` verifies Exponential's signed webhooks over the raw body (size-limited),
  de-duplicates deliveries and hands the event's tags to your purge function.
- **Rich text and images**: `RichText` renders rich text as Qwik elements (links checked, your functions for links,
  embeds and custom tags), `ExpImage` an image alias with width, height, srcset and lazy loading. Both are inline
  components, so they need no optimizer pass of their own.
- **Structural request types**: any Qwik City request event fits the loader and route helpers.
- ESM and CommonJS, strict types, no runtime dependency (Qwik, the client and richtext are peers).

## API reference

Every export with its signature and an example: [docs/api-reference.md](docs/api-reference.md) (generated from the
TSDoc of the source by `npm run docs:api`).

| Export | What it does |
| --- | --- |
| `exponentialQuery(ev, client, document, variables, options?)` | the data; tags the page (`cdn`, `prefix`), drafts with `previewDocument` and `private, no-store` |
| `onPostWebhook(options)` | onPost: raw body (1 MB, 413 beyond), signature, `invalidate(tags)`, `ev.send()` of the answer |
| `onGetPreview({ client })` | onGet of the preview route: token checked, HttpOnly cookie, redirect to a path of the site |
| `onGetPreviewExit()` | onGet that drops the preview cookie |
| `RichText` (`RichTextProps`, `RichTextComponents`) | an inline component: rich text as Qwik elements, no HTML string; your link, embed and custom-tag functions |
| `ExpImage` (`ExpImageProps`) | an inline component: an `<img>` of one image alias with width, height, srcset, sizes, lazy loading |

## Configuration

The main options; every option with its full description: [docs/configuration.md](docs/configuration.md).

| Function / component | Option | Type | Default |
|---|---|---|---|
| `exponentialQuery` | `cdn` | `'cloudflare' \| 'fastly' \| 'netlify' \| 'akamai' \| 'exponential'` | `exponential` |
| `exponentialQuery` | `prefix` | `string` | none |
| `exponentialQuery` | `previewCookie` | `string` | `exp_preview` |
| `exponentialQuery` | `previewDocument` | `string` | none |
| `exponentialQuery` | `overflowCacheControl` | `string` | `no-store` |
| `onPostWebhook` | `secret`, `invalidate` | `string`, `(tags, event) => void \| Promise<void>` | (required) |
| `onPostWebhook` | `limitBytes` | `number` | `1048576` (`DEFAULT_BODY_LIMIT`) |
| `onGetPreview` | `client`, `maxAgeSeconds`, `cookieName`, `secure`, `path` | client, `number`, `string`, `boolean`, `string` | (required), `600`, `exp_preview`, by protocol, `/` |
| `RichText` | `xml` / `document` | `string \| null \| undefined` / `RichTextDocument` | none (renders nothing) |
| `RichText` | `resolveLink`, `links` | function, `RichTextLink[]` | the stored `href` |
| `RichText` | `link`, `embed`, `custom` | functions returning JSX | `<a>`, nothing, a `data-custom` wrapper |
| `RichText` | `headingOffset` | `number` | `0` |
| `ExpImage` | `image`, `alias` | `ImageValueLike \| null \| undefined`, `string` | (required) |
| `ExpImage` | `srcSetAliases`, `sizes`, `class`, `alt` | `string[]`, `string`, `string`, `string` | `[]`, none, none, `''` |
| `ExpImage` | `loading` | `'lazy' \| 'eager'` | `'lazy'` |

## Errors

The package defines no error classes of its own. More: [docs/errors-and-retries.md](docs/errors-and-retries.md).

| Error / answer | When |
|---|---|
| client errors (`ExponentialGraphQLError`, `ExponentialRateLimitError`, `ExponentialHttpError`, `ExponentialNetworkError`, `ExponentialTimeoutError`, `ExponentialShieldChallengeError`) | thrown by `exponentialQuery` as the client throws them: the loader fails unless you catch them |
| `TypeError` | a bad `prefix`; building `onPostWebhook` with an empty secret or a bad `limitBytes`; building the preview handlers with a bad cookie name, path or max age |
| `400` / `401` / `405` / `413` / `500` from `onPostWebhook` | no event; a bad signature; another method; a body over the limit; a body read before, or `invalidate` threw |
| `400` / `401` / `503` from `onGetPreview` | no well-formed token; the site refused it; the site could not be reached |
| `XmlParseError` (of `@exponentialcms/richtext`) | `RichText` got XML that does not parse (while rendering) |

## Runtime compatibility

| Runtime | Supported | Tested in CI |
|---|---|---|
| Node.js 20, 22, 24 | yes | yes |
| Qwik 1.x (`RichText`, `ExpImage`) | yes | yes with 1.20: the tests render them with `renderToString` of `@builder.io/qwik/server` |
| Qwik City 1.x | yes (structural types) | not tested in CI: a stand-in with the same fields is |
| Adapters: Node, Vercel Edge, Netlify Edge, Cloudflare Pages, Deno, static | current | not tested in CI: Web APIs only |
| Exponential | 6.0 and later, GraphQL API on | a daily live job |

## Security

- **API keys stay on the server**: keep the client in server code (`routeLoader$`, `server$`, route handlers); an API
  key never belongs in a component that runs in the browser.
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
- `RichText` builds Qwik elements (every text escaped, no HTML string; unsafe link addresses become text,
  `rel="noopener noreferrer"` on `_blank`); `ExpImage` refuses `javascript:` and `data:` addresses. More:
  [docs/security.md](docs/security.md).

## Related packages

- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client): the GraphQL client, cache tags, webhooks, previews.
- [@exponentialcms/richtext](https://github.com/se7enxweb/exponentialcms-richtext): the rich text parser.
- [@exponentialcms/react](https://github.com/se7enxweb/exponentialcms-react): the same components for React.
- [@exponentialcms/web-components](https://github.com/se7enxweb/exponentialcms-web-components): custom elements for pages without a framework.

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

Exponential itself: [doc.exponential.earth](https://doc.exponential.earth/) and
[github.com/se7enxweb/exponential](https://github.com/se7enxweb/exponential).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). The checks CI runs:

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
