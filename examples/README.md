# Examples

**What this is.** Runnable programs that cover every export of `@exponentialcms/qwik`. Each runs against the mock site
of [`_mock/site.ts`](_mock/site.ts) with a stand-in request event ([`_mock/qwik.ts`](_mock/qwik.ts)), asserts what it
does, and runs in CI. **When to use it.** Copy the one closest to your route.

Quick example, run them all:

```bash
npm ci && npm run build && npm run examples
```

| # | Example | Shows |
|---|---|---|
| 01 | [quickstart](01-quickstart/) | `exponentialQuery` in a `routeLoader$`, the Cloudflare tag header |
| 02 | [parallel-loaders](02-parallel-loaders/) | loaders sharing one tag header, `cdn`, `prefix` |
| 03 | [previews-in-loaders](03-previews-in-loaders/) | `previewDocument`, `previewCookie`, private pages |
| 04 | [cache-policy-and-overflow](04-cache-policy-and-overflow/) | private pages, cookies, `overflowCacheControl` |
| 05 | [webhook-route](05-webhook-route/) | `onPostWebhook`, `DEFAULT_BODY_LIMIT`, every status |
| 06 | [preview-routes](06-preview-routes/) | `onGetPreview`, `onGetPreviewExit` |
| 07 | [errors-in-loaders](07-errors-in-loaders/) | mapping client errors to 404, 401, 503 |
| 08 | [structural-types](08-structural-types/) | `RequestEventLike`, `RequestEventSendLike`, `RequestHandlerLike`, `QwikQueryOptions` |

Qwik is not installed in this repository: the stand-in has exactly the fields the package reads. In your app Qwik City
passes its real `RequestEvent`.
