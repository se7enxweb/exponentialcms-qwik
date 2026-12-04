# 06: The preview routes

**Shows:** `onGetPreview()` and `onGetPreviewExit()` as `onGet` handlers: a valid token (307 with the cookie), a
refused token (401), an off-site target (redirected to `/`), leaving the preview.

```bash
npm run build && npm run examples -- 06
```

The token comes from the mutation `createPreviewToken` (see `@exponentialcms/write`). Use the same cookie name in
`onGetPreview({ cookieName })`, `onGetPreviewExit({ cookieName })` and `exponentialQuery(..., { previewCookie })`.
