# Installation

**What this is.** How to add `@exponentialcms/qwik` to a Qwik City app with each package manager, and what each runtime
needs. **When to use it.** Setting up a project.

Quick example:

```bash
npm install @exponentialcms/client @exponentialcms/qwik
```

## Package managers

| Tool | Command |
|---|---|
| npm | `npm install @exponentialcms/client @exponentialcms/qwik` |
| pnpm | `pnpm add @exponentialcms/client @exponentialcms/qwik` |
| Yarn | `yarn add @exponentialcms/client @exponentialcms/qwik` |
| Bun | `bun add @exponentialcms/client @exponentialcms/qwik` |
| Deno | `deno add npm:@exponentialcms/client npm:@exponentialcms/qwik` |

`@exponentialcms/client` (^1.0.0) is a **peer dependency**: install it yourself, so your app and this package share one
client version. The package has no other runtime dependency and imports nothing from Qwik: its types are structural.

### Before the first npm release

Until 1.0.0 is on the npm registry, install both from GitHub. Both build themselves on install (`prepare`):

```bash
npm install github:se7enxweb/exponentialcms-client github:se7enxweb/exponentialcms-qwik
pnpm add github:se7enxweb/exponentialcms-client github:se7enxweb/exponentialcms-qwik
```

Pin commits for reproducible builds (`github:se7enxweb/exponentialcms-qwik#<commit>`).

## Compatibility

| | Version | Tested in CI | Notes |
|---|---|---|---|
| Node.js | 20, 22, 24 | yes | the package, its tests, the examples |
| Qwik City | 1.x | no | the types are structural: `RequestEvent` and `RequestEventLoader` fit; CI uses a stand-in with the same fields. Qwik 2 renames the packages (`@qwik.dev/router`); its request event has the same fields, but it is not tested |
| `@exponentialcms/client` | ^1.0.0 (from the commit with `applyCacheTags`, `makePrivate`, raw-byte webhooks) | yes, pinned | |
| Adapters: Node (Express, Fastify), Vercel Edge, Netlify Edge, Cloudflare Pages, Deno, Bun, static | current | no | only Web APIs are used: `Request`, `Response`, `Headers`, Web Crypto |

"No" means the code uses only what those platforms provide, but CI does not run there.

## Module formats

ESM (`dist/esm`) and CommonJS (`dist/cjs`), both with types. Qwik's build (Vite) uses the ESM build.

## TypeScript

The types need `lib` with `DOM` (for `Request`, `Response`, `Headers`), which a Qwik app already has. With
`exactOptionalPropertyTypes`, pass only options you set (no `previewDocument: undefined`).
