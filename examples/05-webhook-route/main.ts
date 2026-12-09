// The webhook end point as onPost: verified, de-duplicated, purged, answered.
import assert from 'node:assert/strict';
import { signWebhook } from '@exponentialcms/client';
import { DEFAULT_BODY_LIMIT, onPostWebhook } from '@exponentialcms/qwik';
import { show } from '../_mock/site.js';
import { requestEvent } from '../_mock/qwik.js';

const secret = 'the-signing-secret';
const purged: string[][] = [];
// src/routes/api/revalidate/index.ts
const onPost = onPostWebhook({ secret, tagPrefix: 'blog-', invalidate: (tags) => void purged.push(tags) });

async function delivery(id: string, body = JSON.stringify({ data: { contentEvent: { id: 'e1', event: 'publish', time: '2026-12-04T10:00:00Z', objectId: 312, nodeIds: [868], parentNodeIds: [556] } }, extensions: { schema: 'exp-graphql-webhook/1', webhook: 'front', delivery: id, attempt: 1 } })) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  return requestEvent('https://www.example.com/api/revalidate', {
    method: 'POST',
    body,
    headers: { 'X-Exponential-Timestamp': timestamp, 'X-Exponential-Signature': await signWebhook(secret, timestamp, body), 'X-Exponential-Delivery': id },
  });
}

const first = await delivery('d1');
await onPost(first);
show(first.sent[0]?.status, purged[0]);
assert.equal(first.sent[0]?.status, 204);
assert.deepEqual(purged[0], ['blog-c312', 'blog-l868', 'blog-pl556', 'blog-l556', 'blog-p556', 'blog-dq']);

const again = await delivery('d1');
await onPost(again);
assert.equal(again.sent[0]?.status, 200, 'a repeated delivery');
assert.equal(purged.length, 1);

const forged = requestEvent('https://www.example.com/api/revalidate', { method: 'POST', body: '{}', headers: { 'X-Exponential-Timestamp': '1', 'X-Exponential-Signature': 'sha256=00' } });
await onPost(forged);
assert.equal(forged.sent[0]?.status, 401);

const get = requestEvent('https://www.example.com/api/revalidate');
await onPost(get);
assert.equal(get.sent[0]?.status, 405);
assert.equal(get.sent[0]?.headers.get('Allow'), 'POST');

// a middleware that read the body first (parseBody) leaves nothing to verify
const read = await delivery('d2');
await read.request.text();
await onPost(read);
assert.equal(read.sent[0]?.status, 500);

// size limits
assert.equal(DEFAULT_BODY_LIMIT, 1_048_576);
const small = onPostWebhook({ secret, invalidate: () => undefined, limitBytes: 64 });
const large = await delivery('d3');
await small(large);
assert.equal(large.sent[0]?.status, 413);
assert.throws(() => onPostWebhook({ secret, invalidate: () => undefined, limitBytes: 0 }), TypeError);
assert.throws(() => onPostWebhook({ secret: '', invalidate: () => undefined }), TypeError);
