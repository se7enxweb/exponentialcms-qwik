// A routeLoader$ that reads a page and tags it for the CDN.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { exponentialQuery } from '@exponentialcms/qwik';
import { mockSite, show } from '../_mock/site.js';
import { requestEvent } from '../_mock/qwik.js';

const site = mockSite({
  operations: {
    Page: (req) => ({ data: { node: { name: `Page ${String(req.variables?.['alias'])}` } }, cacheTags: ['ez-all', 'c312', 'l868', 'pl556'] }),
  },
});
const client = createClient({ url: 'https://cms.example.com', siteaccess: 'site', fetch: site.fetch });
const PAGE = 'query Page($alias: String!) { node(urlAlias: $alias) { name } }';

// what Qwik City hands the loader of src/routes/[...path]/index.tsx for /news, after onGet set the cache policy
const ev = requestEvent('https://www.example.com/news', { params: { path: 'news' }, cacheControl: 'public, max-age=60, s-maxage=3600' });

// export const usePage = routeLoader$((ev) => exponentialQuery(ev, client, PAGE, { alias: ev.params.path }, { cdn: 'cloudflare' }));
const data = await exponentialQuery<{ node: { name: string } | null }>(ev, client, PAGE, { alias: ev.params['path'] ?? '' }, { cdn: 'cloudflare' });

show(data, ev.headers.get('Cache-Tag'));
assert.equal(data.node?.name, 'Page news');
assert.equal(ev.headers.get('Cache-Tag'), 'ez-all,c312,l868,pl556');
assert.equal(ev.headers.get('Cache-Control'), 'public, max-age=60, s-maxage=3600', 'the page policy stays');
assert.equal(site.requests[0]?.headers.get('Cookie'), null, 'visitor cookies never go to the API');
