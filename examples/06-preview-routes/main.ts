// The preview routes as onGet handlers.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { onGetPreview, onGetPreviewExit } from '@exponentialcms/qwik';
import { mockSite, show } from '../_mock/site.js';
import { requestEvent } from '../_mock/qwik.js';

const site = mockSite({
  operations: {
    ExponentialPreviewCheck: (req) =>
      req.variables?.['token'] === 'exp1.valid'
        ? { data: { preview: { id: 59338 } } }
        : { data: { preview: null }, errors: [{ message: 'The preview token is not valid.', extensions: { code: 'FORBIDDEN' } }] },
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch, retry: false });

// src/routes/api/preview/index.ts
const onGet = onGetPreview({ client, maxAgeSeconds: 900 });
const ok = requestEvent('https://www.example.com/api/preview?token=exp1.valid&to=/news');
await onGet(ok);
show(ok.sent[0]?.status, ok.sent[0]?.headers.get('Set-Cookie'));
assert.equal(ok.sent[0]?.status, 307);
assert.equal(ok.sent[0]?.headers.get('Location'), '/news');
assert.match(ok.sent[0]?.headers.get('Set-Cookie') ?? '', /^exp_preview=exp1\.valid; Path=\/; HttpOnly; SameSite=Lax; Max-Age=900; Secure$/);

const bad = requestEvent('https://www.example.com/api/preview?token=exp1.forged&to=/news');
await onGet(bad);
assert.equal(bad.sent[0]?.status, 401);

const offsite = requestEvent('https://www.example.com/api/preview?token=exp1.valid&to=//evil.example');
await onGet(offsite);
assert.equal(offsite.sent[0]?.headers.get('Location'), '/');

// src/routes/api/preview/exit/index.ts
const onGetExit = onGetPreviewExit();
const left = requestEvent('https://www.example.com/api/preview/exit?to=/news');
await onGetExit(left);
assert.equal(left.sent[0]?.status, 307);
assert.match(left.sent[0]?.headers.get('Set-Cookie') ?? '', /Max-Age=0/);
