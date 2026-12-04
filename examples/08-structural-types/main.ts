// The types are structural: any object with the right fields works, Qwik's own events included.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import {
  exponentialQuery,
  onGetPreviewExit,
  type QwikQueryOptions,
  type RequestEventLike,
  type RequestEventSendLike,
  type RequestHandlerLike,
} from '@exponentialcms/qwik';
import { mockSite } from '../_mock/site.js';

const site = mockSite({ operations: { Page: () => ({ data: { ok: true }, cacheTags: ['ez-all', 'c1'] }) } });
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch });

// the smallest RequestEventLike: a request and response headers (cookie and params are optional)
const minimal: RequestEventLike = { request: new Request('https://www.example.com/'), headers: new Headers() };
const options: QwikQueryOptions = { cdn: 'akamai' };
await exponentialQuery(minimal, client, 'query Page { ok }', undefined, options);
assert.equal(minimal.headers.get('Edge-Cache-Tag'), 'ez-all,c1');

// a client stand-in: only execute() is used
const fake = { execute: client.execute.bind(client) };
await exponentialQuery(minimal, fake, 'query Page { ok }');

// the handlers take any { request, send }
let answered: Response | undefined;
const ev: RequestEventSendLike = { request: new Request('https://www.example.com/api/preview/exit'), send: (r) => (answered = r) };
const handler: RequestHandlerLike = onGetPreviewExit({ cookieName: '__Host-exp_preview' });
await handler(ev);
assert.match(answered?.headers.get('Set-Cookie') ?? '', /^__Host-exp_preview=;/);
