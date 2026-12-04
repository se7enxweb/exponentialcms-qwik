# 05: The webhook route

**Shows:** `onPostWebhook()` and `DEFAULT_BODY_LIMIT`: 204, a repeated delivery (200), a forged request (401), a
wrong method (405 with `Allow: POST`), a body read before the handler (500), a body over the limit (413), and the
errors when the handler is built.

```bash
npm run build && npm run examples -- 05
```

```ts
// src/routes/api/revalidate/index.ts
import { onPostWebhook } from '@exponentialcms/qwik';

declare const cdn: { purgeTags(tags: string[]): Promise<void> };
export const onPost = onPostWebhook({
  secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
  invalidate: (tags) => cdn.purgeTags(tags),
});
```

On the server: `./console exp:graphql:webhooks --add=front --url=https://www.example.com/api/revalidate
--events=publish,update,move,hide,reveal,trash,delete,clear --apply`.
