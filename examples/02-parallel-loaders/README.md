# 02: Several loaders, one tag header

**Shows:** `exponentialQuery()` from loaders that run in parallel, the `cdn` and `prefix` options, the default
`X-Exponential-Cache-Tags` header.

```bash
npm run build && npm run examples -- 02
```

Qwik City runs the `routeLoader$`s of a page in parallel, and they share `ev.headers`. Each call merges its tags with
the tags already in the header, so the page ends up tagged with everything it shows. Use the same `prefix` in the
webhook route's `tagPrefix`, so purges match.
