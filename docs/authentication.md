# Authentication

**What this is.** Which credentials the client of a Qwik City app should carry, where they live, and what this package
does with cookies and headers of visitors. **When to use it.** Before reading content the role Anonymous may not read.

Quick example, an anonymous client for public pages and a keyed one for server-only work:

```ts
import { apiKey, createClient } from '@exponentialcms/client';

export const publicClient = createClient({ url: 'https://cms.example.com', siteaccess: 'site' });
export const adminClient = createClient({
  url: 'https://cms.example.com',
  auth: apiKey(process.env['EXPONENTIAL_API_KEY'] ?? 'expk_missing'),
});
```

## The package itself signs in as nobody

`@exponentialcms/qwik` never adds credentials: it uses the client you pass. It never forwards the visitor's cookies or
`Authorization` header to the API. The preview token is a GraphQL variable, not a credential header.

## Which client where

| Code | Client | Why |
|---|---|---|
| loaders of pages a CDN caches | anonymous | a cached page must show what every visitor may see |
| loaders of pages for signed-in visitors | a client with the visitor's OAuth token (`bearerToken`) | the visitor's own policies; make the page private |
| `onGetPreview` | anonymous | a preview token is its own permission |
| build steps, server-only jobs | `apiKey()` with `graphql:read` (`graphql:write` to write) | the key owner's policies |

## Where keys live

Only in server code: loaders, actions, `server$`, route handlers. Qwik never ships those to the browser. Read the key
from the environment (`process.env`, or `ev.env.get()` on edge platforms). Never import a keyed client into a
component file that also exports a component used in the browser unless every use is inside `server$` or a loader.

## Signed-in visitors

Make a client per request with the visitor's token and keep the page private:

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { bearerToken } from '@exponentialcms/client';
import { exponentialQuery } from '@exponentialcms/qwik';

export const useAccount = routeLoader$((ev) => {
  ev.cacheControl('private');
  const token = ev.cookie.get('session')?.value ?? '';
  const asVisitor = client.with({ auth: bearerToken(token) });
  return exponentialQuery(ev, asVisitor, '{ currentUser { name } }');
});
```

With `private` set first, `exponentialQuery` writes no tags. More on keys, scopes and tokens:
[exponential-background.md](exponential-background.md#signing-in-anonymous-keys-tokens).
