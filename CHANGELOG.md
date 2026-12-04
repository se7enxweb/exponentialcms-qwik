# Changelog

## 1.0.0 (not released yet)

- Updated: documentation: a guide per topic, deep dives on loaders, previews and webhooks, an API reference generated
  from TSDoc with an example for every export, and 8 runnable examples; CI type-checks every code block and runs the
  examples. The README's preview query aliases `preview` as `node`, so drafts render.
- Added: `exponentialQuery()` for routeLoader$: the purge tags of the page in the tag header of the CDN, drafts
  (`previewDocument` with the token as a variable) as `private, no-store` without tags or CDN cache headers.
- Added: `onPostWebhook()`, `onGetPreview()` and `onGetPreviewExit()`.
- Updated: built on `makePrivate` and `applyCacheTags` of the client: previews drop every CDN cache header and add
  `Vary: Cookie`; parallel loaders keep each other's tags; cookie-setting pages are private; tags that do not fit give
  `no-store` (`overflowCacheControl` replaces `fallbackMaxAge`); the webhook verifies over the exact bytes and checks
  `limitBytes` when it is built.
