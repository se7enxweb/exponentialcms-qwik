# SSR, SSG and the edge

**What this is.** How the package behaves in each way Qwik City renders: server-side rendering per request, static
generation (SSG), and edge adapters, plus resumability and what runs in the browser. **When to use it.** Choosing an
adapter, or wondering why a header does not appear.

Quick example, the same loader works in every mode:

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';

export const usePage = routeLoader$((ev) =>
  exponentialQuery(ev, client, 'query ($alias: String!) { node(urlAlias: $alias) { name } }', { alias: ev.params['path'] ?? '' }),
);
```

## Server-side rendering (the default)

Loaders run on the server for every request (or every CDN miss). Everything in this package applies: tags, previews,
private pages. Create the client once per server process (module scope in `src/lib/exponential.ts`).

## Static generation (SSG)

With the static adapter, Qwik City runs the loaders at build time:

- The tags are written to the build's response headers, which a static host ignores. Purge by rebuilding instead: point
  a webhook at your host's build hook through a small verified route (never expose the unsigned build hook itself).
- Previews need a server: a static site cannot read a cookie per request. Keep previews on an SSR deployment (a preview
  host) and the public site static.
- `onStaticGenerate` lists the paths to build; read them with `children(parentId:, depth:)` and cursors (see
  `@exponentialcms/query` for a walker).

## Edge adapters

Vercel Edge, Netlify Edge, Cloudflare Pages and Deno Deploy run the same code; the package and the client use only Web
APIs. Notes:

| Topic | Note |
|---|---|
| secrets | read with `ev.env.get(...)` inside the handler where `process.env` does not exist |
| CDN | the platform's CDN reads its own tag header: `cloudflare` on Cloudflare, `netlify` on Netlify; Vercel purges by path, not tag |
| duplicate deliveries | remembered per isolate only |
| cold starts | creating a client is cheap; no connection is opened ahead |

## Resumability and the browser

Qwik resumes in the browser without re-running loaders: their data is serialized into the page. Nothing of this
package runs in the browser. If a component needs to query from the browser (live search), call a `server$` function
that uses `exponentialQuery(this, ...)`, or use `@exponentialcms/client` anonymously in the browser (CORS needed);
never put a key in a component.

## Choosing

| Content | Visitors | Choose |
|---|---|---|
| changes rarely | many | SSG + rebuild webhook |
| changes often | many | SSR + CDN with tag purges |
| drafts, signed-in visitors | few | SSR, private pages |
