# Configuration reference

**What this is.** Every parameter and option of every function of `@exponentialcms/qwik`, with type, default and an
example, and the options of the client functions they pass on to. **When to use it.** Whenever you set an option.

Quick example, every option of `exponentialQuery()`:

```ts
import { exponentialQuery, type RequestEventLike } from '@exponentialcms/qwik';

declare const ev: RequestEventLike;
await exponentialQuery(ev, client, 'query ($alias: String!) { node(urlAlias: $alias) { name } }', { alias: 'news' }, {
  cdn: 'cloudflare',
  prefix: 'blog-',
  previewCookie: 'exp_preview',
  previewDocument: 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }',
  overflowCacheControl: 'public, max-age=60',
});
```

## `exponentialQuery(ev, client, document, variables?, options?)`

| Parameter | Type | Default | Description |
|---|---|---|---|
| `ev` | `RequestEventLike` | (required) | Qwik City's request event of the loader or handler. Read: `request`, `headers`, `cookie`; nothing else. |
| `client` | `Pick<ExponentialClient, 'execute'>` | (required) | The client of the site. Only `execute()` is called. |
| `document` | `TypedDocument<TData, TVariables> \| string` | (required) | The query. |
| `variables` | `TVariables` | `undefined` | Its variables. With a preview, `token` is added to them. |
| `options` | `QwikQueryOptions` | `{}` | See below. |

### `QwikQueryOptions`

| Option | Type | Default | Description |
|---|---|---|---|
| `cdn` | `'exponential' \| 'cloudflare' \| 'fastly' \| 'netlify' \| 'akamai'` | `'exponential'` | Which tag header to write: `X-Exponential-Cache-Tags`, `Cache-Tag`, `Surrogate-Key`, `Netlify-Cache-Tag` or `Edge-Cache-Tag`. Use the same CDN in every loader of a page. |
| `prefix` | `string` | `''` | Put in front of every tag (several sites in one CDN zone). Letters, digits, `_ . -` only; anything else throws `TypeError`. Use the same prefix as `tagPrefix` of the webhook route. |
| `previewCookie` | `string` | `'exp_preview'` | The cookie that marks a preview. Read from `ev.cookie`, else from the request's `Cookie` header. Must match `cookieName` of the preview routes. |
| `previewDocument` | `string` | none | The document that reads the draft. It runs with the variables plus `token` when the cookie holds a well-formed token (letters, digits, `_ . -`, up to 4096 characters). Without it, a preview cookie still makes the page private, and the normal document runs. |
| `overflowCacheControl` | `string` | `'no-store'` | `Cache-Control` for a page whose tags do not fit into one header (16 000 characters). The default keeps such a page out of every cache, since a purge could not reach it. |

## `onPostWebhook(options)`

All options of the client's `createWebhookReceiver`, plus `limitBytes`:

| Option | Type | Default | Description |
|---|---|---|---|
| `secret` | `string` | (required) | The end point's signing secret. Empty throws `TypeError` when the handler is built. |
| `invalidate` | `(tags: string[], event: ContentEvent) => void \| Promise<void>` | (required) | Purges the tags (your CDN's purge API). An error makes Qwik answer 500, and Exponential retries. |
| `limitBytes` | `number` | `1048576` (`DEFAULT_BODY_LIMIT`) | The largest body; larger answers 413. A positive integer, checked when the handler is built (`TypeError`). It replaces `maxBodyBytes`. |
| `tagPrefix` | `string` | `''` | Put in front of every purged tag; the same as `prefix` of `exponentialQuery`. |
| `onEvent` | `(event, info) => void \| Promise<void>` | none | Called after `invalidate` with `{ name, tags, delivery }`. |
| `toleranceSeconds` | `number` | `300` | How far the timestamp may be from now. |
| `rememberDeliveries` | `number` | `1000` | Delivery ids remembered (per server process) to answer a repeat with 200. |

```ts
import { onPostWebhook } from '@exponentialcms/qwik';

export const onPost = onPostWebhook({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: (tags) => cdn.purgeTags(tags),
  tagPrefix: 'blog-',
  limitBytes: 256 * 1024,
  onEvent: (event, info) => console.log(info.name, event.objectId, info.tags.length),
});
```

## `onGetPreview(options)`

The client's `PreviewHandlerOptions`:

| Option | Type | Default | Description |
|---|---|---|---|
| `client` | `Pick<ExponentialClient, 'request'>` | (required) | Checks the token (`preview(token:)`); needs no sign-in. |
| `maxAgeSeconds` | `number` | `600` | Lifetime of the cookie; the token's own expiry still applies. Not finite throws `TypeError`. |
| `cookieName` | `string` | `'exp_preview'` | Letters, digits, `_`, `-`. `__Host-exp_preview` on shared domains. |
| `secure` | `boolean` | `true` on `https:` | Set `true` behind a proxy that ends TLS (the route then sees `http:`). |
| `path` | `string` | `'/'` | The cookie's `Path`. |

## `onGetPreviewExit(options?)`

| Option | Type | Default | Description |
|---|---|---|---|
| `cookieName` | `string` | `'exp_preview'` | The cookie to drop. |
| `path` | `string` | `'/'` | Its path. |

## Constants

| Export | Value |
|---|---|
| `DEFAULT_BODY_LIMIT` | `1048576` (1 MiB) |

## Environment variables

The package reads none. The docs and examples use, by convention: `EXPONENTIAL_URL`, `EXPONENTIAL_API_KEY` (server
code only), `EXPONENTIAL_WEBHOOK_SECRET`. On platforms without `process.env` (Cloudflare Pages, Deno Deploy), read them
with `ev.env.get(name)` inside the handler.
