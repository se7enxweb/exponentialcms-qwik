# Security

**What this is.** What `@exponentialcms/qwik` does to keep drafts, keys and webhooks safe in a Qwik City app, and what
remains your job. **When to use it.** Before going to production, and in reviews of routes and loaders.

Quick example, the three rules:

```ts
// 1. keys only in server code (src/lib, loaders, route handlers), from the environment
// 2. every webhook verified before purging: use onPostWebhook, never your own JSON route
// 3. any page that can show a draft gets the preview cookie check: always pass previewDocument through exponentialQuery
import { onPostWebhook } from '@exponentialcms/qwik';
export const onPost = onPostWebhook({ secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me', invalidate: (tags) => cdn.purgeTags(tags) });
```

## What the package does

| Risk | Protection |
|---|---|
| a draft cached by the CDN | any preview cookie makes the page `private, no-store`, removes the tag header and every CDN cache header, adds `Vary: Cookie`, before and after the query |
| a loader making a draft public again | `makePrivate` runs again after the query |
| a cached page for one visitor | a page that sets a cookie is made private; a private page gets no tags |
| a purge missing a page | tags are never cut; too many give `no-store` |
| forged or replayed webhooks | HMAC-SHA-256 over the raw bytes, constant-time compare, a 300 s window |
| huge webhook bodies | `limitBytes` (1 MiB), declared or streamed, 413 |
| a body re-encoded by middleware | refused with 500 instead of verifying something else |
| open redirects | the preview routes redirect only to paths of this site |
| a preview token stolen by script | `HttpOnly`, `SameSite=Lax`, `Secure` on https |
| token injection | the token goes to the API only as a GraphQL variable, and only when well-formed |
| visitor credentials leaking to the CMS | the visitor's cookies and headers are never sent to the API |

## Your part

- **Keys** stay in server code and in the platform's secrets. A public page uses an anonymous client.
- **Rich text HTML** from the API is editor content: render it with `@exponentialcms/richtext` (allow-list) or
  sanitize it; never `dangerouslySetInnerHTML` untrusted strings.
- **Variables, not interpolation:** never build query text from route params.
- **Cookie names** must match across the preview routes and loaders; use `__Host-exp_preview` on shared domains.
- **Behind a TLS proxy** set `secure: true` on `onGetPreview`.
- **Middleware** must not read the webhook route's body.

## Reporting a vulnerability

Privately to the maintainers (info@se7enx.com or the repository's security policy), not in a public issue.
