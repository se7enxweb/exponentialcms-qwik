# 04: Cache policy and overflow

**Shows:** how `exponentialQuery()` follows the page's `Cache-Control`, a `Set-Cookie`, and the option
`overflowCacheControl`.

```bash
npm run build && npm run examples -- 04
```

| The page | Result |
|---|---|
| public (or no `Cache-Control`) | tags merged into the CDN tag header |
| `private` or `no-store` | no tags; every CDN cache header removed |
| sets a cookie through `ev.headers` | made private (`private, no-store`, `Vary: Cookie`) |
| tags longer than one header (16 000 characters) | no tags, no CDN cache headers, `Cache-Control: no-store` or `overflowCacheControl`, for the rest of the page |

Set the cache policy in `onGet` or `onRequest`: they run before the loaders.
