# 03: Previews in loaders

**Shows:** `exponentialQuery()` with the options `previewDocument` and `previewCookie`; the page made private.

```bash
npm run build && npm run examples -- 03
```

| Cookie | Document that runs | Page |
|---|---|---|
| none | the normal document | tagged, your cache policy |
| a well-formed token, `previewDocument` set | `previewDocument` with the variables plus `token` | `private, no-store`, no tags, no CDN cache headers, `Vary: Cookie` |
| any other value, or no `previewDocument` | the normal document | private all the same |

Alias the preview field (`node: preview(token: $token) { ... }`) so both documents answer the same shape and the
component does not need to know which one ran.
