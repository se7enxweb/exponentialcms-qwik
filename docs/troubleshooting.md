# Troubleshooting

**What this is.** Symptoms, causes and fixes for `@exponentialcms/qwik`. **When to use it.** Something does not work.

Quick example, see what a loader wrote:

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';

export const usePage = routeLoader$(async (ev) => {
  const data = await exponentialQuery(ev, client, '{ siteaccess { name } }', undefined, { cdn: 'cloudflare' });
  console.log('Cache-Control', ev.headers.get('Cache-Control'), 'Cache-Tag', ev.headers.get('Cache-Tag'));
  return data;
});
```

| Symptom | Cause | Fix |
|---|---|---|
| no tag header on the page | the query ran in a component (`useResource$`) or a `server$` call, which cannot set page headers | query in a `routeLoader$` or `onGet` |
| no tag header, policy is private | `onGet` set `private` or `no-store`, or a cookie is set on the response | intended: private pages are not tagged |
| page is `private, no-store` unexpectedly | a preview cookie is present (any value) | `/api/preview/exit`, or clear the cookie |
| page is `no-store`, no tags | too many tags for one header | fewer queries per page, or `overflowCacheControl` |
| tags in two headers | loaders use different `cdn` values | one `cdn` for every loader |
| purges do nothing | `prefix` in loaders and `tagPrefix` in the webhook route differ, or the CDN reads another header | align them; check the CDN |
| preview shows the published page | `previewDocument` not set, or the cookie name differs between routes and loaders | set both the same |
| preview page renders empty | the preview document answers another shape (`preview` instead of `node`) | alias: `node: preview(token: $token) { ... }` |
| preview fails after some minutes | the token expired (`FORBIDDEN`) | catch it and redirect to `/api/preview/exit` ([previews.md](previews.md)) |
| `onGetPreview` answers 401 | the token is expired, changed, or the site's secret key rotated | create a new token |
| `onGetPreview` answers 503 | the site cannot be reached from the server | check the URL, network, rate limits |
| webhook answers 401 `bad_signature` | wrong secret, or a proxy changed the body | check the secret; no body rewriting |
| webhook answers 401 `stale_timestamp` | the server clock is off | NTP |
| webhook answers 500 "the request body was read" | a middleware read the body | exclude the route from that middleware |
| webhook answers 400 | the end point sends `Payload=query` | `Payload=event` |
| `TypeError` at start-up | empty webhook secret, bad `limitBytes`, bad cookie name | check the environment and options |
| `TypeError` from a loader | a `prefix` with other characters than letters, digits, `_ . -` | fix the prefix |

Client-side errors (`ExponentialError` and its kinds): see `@exponentialcms/client`'s troubleshooting page.
