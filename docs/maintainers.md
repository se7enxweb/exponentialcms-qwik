# Maintainer guide

**What this is.** How `@exponentialcms/qwik` is built, tested, documented and released. **When to use it.** Before a
pull request and before a release.

Quick example, the full local check CI runs:

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run check:cjs && npm run docs:check && npm run examples && npm pack --dry-run
```

## Architecture

One file, `src/index.ts`, about 170 lines, built on `@exponentialcms/client`:

| Export | Built on |
|---|---|
| `exponentialQuery` | `client.execute`, `applyCacheTags`, `makePrivate`, `readCookie`, `PREVIEW_COOKIE` |
| `onPostWebhook` | `createWebhookReceiver`, `webhookResponse` |
| `onGetPreview`, `onGetPreviewExit` | `createPreviewHandler`, `createPreviewExitHandler` |
| `RequestEventLike`, `RequestEventSendLike`, `RequestHandlerLike` | structural types: nothing of Qwik is imported |

Rules: no runtime dependency besides the client peer; no Qwik import (structural types keep the package usable with
any Qwik version and in tests); private by default; every behavior that the client already has is delegated to it,
so fixes land once.

## Scripts

| Script | Does |
|---|---|
| `build` | ESM and CommonJS builds in `dist/` |
| `typecheck`, `lint`, `test` | `tsc`, ESLint strict, `node:test` over `test/` |
| `check:cjs` | requires the CommonJS build |
| `docs:api` | regenerates `docs/api-reference.md` from TSDoc |
| `docs:check` | fails on a stale API reference, an export without `@example`, an unclosed example fence; type-checks every code block of README, docs and example READMEs against the built package |
| `examples` | compiles and runs every example against the mock site |

The doc check uses `scripts/doc-globals.d.ts` (ambient `client`, `cdn`, `request`), `scripts/doc-shims.d.ts`
(stand-ins for `@builder.io/qwik`, `@builder.io/qwik-city`, `~/lib/exponential`) and
`scripts/doc-check.config.json` (Qwik's JSX runtime). A block that shows several files, each opened by a
`// path/file.ts` line, is checked one file at a time.

## CI

`ci.yml` (Node 20, 22, 24): lint, typecheck, test, build, check:cjs, docs:check, examples, pack. `live.yml`: a daily
smoke test against an Exponential 6 site (maintained separately).

## Adding things

- **An option of `exponentialQuery`:** add it to `QwikQueryOptions` with TSDoc and a default; pass it on to the client
  helper; test it with the stand-in event; document it in [configuration.md](configuration.md) and
  [loaders.md](loaders.md); extend an example.
- **A new route handler:** wrap the client's Web handler (`(request) => Response`) as `(ev) => ev.send(...)`; keep the
  `RequestHandlerLike` type; add an example with every status.
- **A new datatype or field of the server:** nothing here; it belongs in `@exponentialcms/datatypes` and `codegen`.
  Update the shared datatype table of [exponential-background.md](exponential-background.md) in every package.
- **A new CDN:** the client's `CdnName` decides; once the client supports it, it works here.

## Regenerating from the schema

The package has no generated code. Apps generate their types with `@exponentialcms/codegen` and pass typed documents
to `exponentialQuery`.

## Release checklist

1. Choose the version ([upgrading.md](upgrading.md)); check existing tags and npm versions first.
2. Bump `package.json` and the `CHANGELOG.md` heading in one commit; CI green on `main`.
3. Raise the client peer range if a new client feature is used.
4. `npm pack` and inspect: `dist/`, `src/`, `docs/`, README, LICENSE, CHANGELOG.
5. A maintainer tags `v<version>`, publishes, creates the GitHub release. A published version is permanent: never move
   a tag or re-publish.
