// What a loader sees when the site refuses or fails, and how to answer the visitor.
import assert from 'node:assert/strict';
import { createClient, ExponentialError, ExponentialGraphQLError } from '@exponentialcms/client';
import { exponentialQuery, type RequestEventLike } from '@exponentialcms/qwik';
import { mockSite, show } from '../_mock/site.js';
import { requestEvent } from '../_mock/qwik.js';

const site = mockSite({
  operations: {
    Page: (req) => (req.variables?.['alias'] === 'missing' ? { data: { node: null } } : { data: { node: { name: 'News' } } }),
    Draft: () => ({ data: { node: null }, errors: [{ message: 'The preview token has expired.', path: ['node'], extensions: { code: 'FORBIDDEN' } }] }),
    Down: () => ({ status: 503, text: 'Service Unavailable' }),
  },
});
const client = createClient({ url: 'https://cms.example.com', fetch: site.fetch, retry: false });
type Data = { node: { name: string } | null };

/** What Qwik's ev.error(status, message) would throw. */
class HttpStatus extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

// a loader that turns the outcomes into statuses
async function load(ev: RequestEventLike, alias: string, document = 'query Page($alias: String!) { node(urlAlias: $alias) { name } }'): Promise<Data> {
  try {
    const data = await exponentialQuery<Data>(ev, client, document, { alias }, { previewDocument: 'query Draft($alias: String!, $token: String!) { node: preview(token: $token) { name } }' });
    if (!data.node) throw new HttpStatus(404, 'not found');
    return data;
  } catch (error) {
    if (error instanceof ExponentialGraphQLError && error.hasCode('FORBIDDEN')) throw new HttpStatus(401, 'the preview has expired: /api/preview/exit');
    if (error instanceof ExponentialError) throw new HttpStatus(503, `the site cannot be read (${error.kind})`);
    throw error;
  }
}

assert.equal((await load(requestEvent('https://www.example.com/news'), 'news')).node?.name, 'News');
await assert.rejects(load(requestEvent('https://www.example.com/missing'), 'missing'), (e) => e instanceof HttpStatus && e.status === 404);
await assert.rejects(load(requestEvent('https://www.example.com/news', { cookies: { exp_preview: 'exp1.old' } }), 'news'), (e) => e instanceof HttpStatus && e.status === 401);
await assert.rejects(load(requestEvent('https://www.example.com/news'), 'news', 'query Down { node(id: 2) { name } }'), (e) => e instanceof HttpStatus && e.status === 503);
show('statuses mapped');
