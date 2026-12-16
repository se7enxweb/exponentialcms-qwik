# Changelog

## 1.0.3 (2026-12-10)

- Updated: Published from GitHub Actions with npm provenance: the package page on npmjs.com links the commit
  and the workflow run that built this version. The code is the same as in 1.0.2.

## 1.0.2 (2026-12-09)

The first release on npm. The GitHub tag v1.0.0 marks an earlier state of this work and was never published
to npm; everything since the start of the package is listed here.

- Added: the inline components `RichText` (rich text as Qwik elements, no HTML string; your link, embed and
  custom-tag functions) and `ExpImage` (an image alias with width, height, srcset, sizes, lazy loading).
  `@builder.io/qwik` and `@exponentialcms/richtext` are peers now.
- Updated: The webhook route purges what `@exponentialcms/client` 1.0.2 purges for an event: `p<parent>`, `p<node>`
  of its paths, the server's `purgeTags` and `dq` (search answers) for every content event. Docs and tests follow.
- Updated: README follows the package standard (install, quick start, API reference, configuration, errors,
  runtime compatibility with what CI really tests, security, related packages, documentation, contributing).
- Updated: The license expression is `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`, in that order everywhere.
  LICENSING.md explains the choice, the texts are in the root (LICENSE-*) and in LICENSES/ with REUSE.toml, so
  GitHub and npm both detect the licenses.
- Added: CONTRIBUTING.md, and the release workflow: a tag `v<version>` on main publishes the package to npm with
  provenance after the release gates (metadata, license, docs, npm pack contents, publint, Are the types wrong?).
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
