# FAQ

**What this is.** Short answers about `@exponentialcms/qwik`. **When to use it.** Before opening an issue.

Quick example: *Can I use it without a CDN?* Yes; the tag header is then simply ignored:

```ts
import { exponentialQuery, type RequestEventLike } from '@exponentialcms/qwik';
declare const ev: RequestEventLike;
const data = await exponentialQuery(ev, client, '{ siteaccess { name } }');
```

**Does it depend on Qwik?** No. Its types are structural; any object with the fields fits, Qwik City's events included.

**Does it cache answers itself?** No. It tags pages for a CDN and purges by webhook; caching is the CDN's job.

**Why is my page private?** A preview cookie is present, the page sets a cookie, or `onGet` made it private.

**Can loaders run in parallel?** Yes; they merge their tags into the shared header.

**Does it work with `server$`?** Yes, `exponentialQuery(this, ...)`; tags then go to that call's response.

**Can I use it on Cloudflare Pages / Vercel Edge / Deno?** Yes; only Web APIs are used. Read secrets with `ev.env`.

**Does the visitor's cookie reach the CMS?** Never.

**Which Qwik versions?** Qwik City 1.x; Qwik 2 (`@qwik.dev/router`) should fit but is not tested.

**Where is the client documented?** In `@exponentialcms/client`; the server essentials are in
[exponential-background.md](exponential-background.md).
