# @exponentialcms/qwik

[![CI](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-qwik/actions/workflows/live.yml)

[Exponential CMS](https://github.com/se7enxweb/exponential) integration for **Qwik City**: queries in `routeLoader$`
that tag the page for the CDN and keep drafts private, the webhook end point as `onPost`, and the draft preview
routes as `onGet`. TypeScript, ESM and CommonJS, no runtime dependencies (`@exponentialcms/client` is a peer). The
types are structural (a `RequestEvent` fits), so Qwik is not a dependency.

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/client` ^1.0.0.

```sh
npm install @exponentialcms/client @exponentialcms/qwik
```

## Pages

```tsx
// src/lib/exponential.ts (server code only)
import { createClient } from '@exponentialcms/client';
export const client = createClient({ url: process.env.EXPONENTIAL_URL!, siteaccess: 'site' });

// src/routes/[...path]/index.tsx
import { component$ } from '@builder.io/qwik';
import { routeLoader$, type RequestHandler } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';
import { client } from '~/lib/exponential';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
const PREVIEW = 'query ($alias: String!, $token: String!) { preview(token: $token) { name } }';

export const onGet: RequestHandler = ({ cacheControl }) => {
  cacheControl({ public: true, maxAge: 60, sMaxAge: 3600 });
};

export const usePage = routeLoader$((ev) =>
  exponentialQuery(ev, client, PAGE, { alias: ev.params.path }, { cdn: 'cloudflare', previewDocument: PREVIEW }),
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
export const onPost = onPostWebhook({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!, invalidate: (tags) => cdn.purgeTags(tags) });

// src/routes/api/preview/index.ts: /api/preview?token=<preview token>&to=/news/a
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

See [docs/guide.md](docs/guide.md) for the longer how-to.

## License

GNU General Public License v2.0 or (at your option) any later version. Copyright (C) Exponential Foundation and 7x.
