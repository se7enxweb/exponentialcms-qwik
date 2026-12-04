# Errors and retries

**What this is.** What fails where, what this package throws or answers, and how retries work. **When to use it.**
Writing error handling in loaders and routes.

Quick example, a loader that answers 404 and 503 properly:

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { ExponentialError } from '@exponentialcms/client';
import { exponentialQuery } from '@exponentialcms/qwik';

export const usePage = routeLoader$(async (ev) => {
  try {
    const data = await exponentialQuery<{ node: { name: string } | null }>(ev, client, 'query ($alias: String!) { node(urlAlias: $alias) { name } }', { alias: ev.params['path'] ?? '' });
    if (!data.node) throw ev.error(404, 'not found');
    return data;
  } catch (error) {
    if (error instanceof ExponentialError) throw ev.error(503, 'the content is not available right now');
    throw error;
  }
});
```

## `exponentialQuery`

It throws exactly what the client throws, after the client's own retries:

| Client error | When | Suggested answer |
|---|---|---|
| `ExponentialGraphQLError` | the answer has errors (`codes`: `FORBIDDEN`, `BAD_USER_INPUT`, `VALIDATION` ...) | `FORBIDDEN` in a preview: exit the preview; `VALIDATION`: a deploy problem, 500 |
| `ExponentialRateLimitError` | 429 | 503 with `Retry-After` |
| `ExponentialShieldChallengeError` | the request shield's browser check | exempt `/api/**` on the site |
| `ExponentialHttpError`, `ExponentialNetworkError`, `ExponentialTimeoutError` | no usable answer | 503 |
| `TypeError` | a `prefix` with characters other than letters, digits, `_ . -` | fix the option |

A `null` node is **not** an error: content that does not exist and content the visitor may not read both answer
`null`. Answer 404.

## Route handlers

| Handler | Answers |
|---|---|
| `onPostWebhook` | 204, 200 duplicate, 400, 401, 405, 413, 500 (body read before, or `invalidate` threw) |
| `onGetPreview` | 307, 400, 401, 405, 503 |
| `onGetPreviewExit` | 307 |

Building a handler can throw `TypeError`: an empty secret or a bad `limitBytes` (`onPostWebhook`); a bad cookie name,
path or max age (`onGetPreview`, `onGetPreviewExit`).

## Retries

The package adds none. The client retries queries on network errors, timeouts, 502/503/504 and short rate limits
(3 attempts by default, `retry` option); it never retries mutations. Exponential retries webhook deliveries for hours
when the route answers anything but 2xx. Details: the client's `docs/errors-and-retries.md`.
