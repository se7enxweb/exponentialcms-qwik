# 01: Quick start

A `routeLoader$` reads a page with `exponentialQuery()` and the page gets the CDN tag header of the answer.

**Shows:** `exponentialQuery()` with `cdn: 'cloudflare'`.

```bash
npm run build && npm run examples -- 01
```

In an app the loader is:

```tsx
// src/routes/[...path]/index.tsx
import { component$ } from '@builder.io/qwik';
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';
import { client } from '~/lib/exponential';

const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';

export const usePage = routeLoader$((ev) =>
  exponentialQuery<{ node: { name: string } | null }>(ev, client, PAGE, { alias: ev.params.path }, { cdn: 'cloudflare' }),
);

export default component$(() => <h1>{usePage().value.node?.name}</h1>);
```

The example runs the same call against the mock site with a stand-in request event (`examples/_mock/qwik.ts`).
