# 07: Errors in loaders

**Shows:** that `exponentialQuery()` throws the client's errors unchanged, and a loader that maps them to statuses:
`node: null` to 404, an expired preview token (`FORBIDDEN`) to 401, anything else from the site to 503.

```bash
npm run build && npm run examples -- 07
```

In Qwik City, throw `ev.error(status, message)` from the loader; the example uses a small class in its place.
