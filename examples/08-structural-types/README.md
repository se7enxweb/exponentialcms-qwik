# 08: Structural types

**Shows:** `RequestEventLike`, `RequestEventSendLike`, `RequestHandlerLike` and `QwikQueryOptions`: the smallest
event that works, a client stand-in with only `execute`, and a handler called with a plain object.

```bash
npm run build && npm run examples -- 08
```

The package imports nothing from Qwik. Qwik City's `RequestEvent` and `RequestEventLoader` fit these types as they
are, which also makes the functions easy to call in tests.
