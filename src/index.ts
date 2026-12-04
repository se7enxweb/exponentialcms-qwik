/**
 * @exponentialcms/qwik: the Exponential CMS in Qwik City. Queries in routeLoader$ that tag the page for the CDN (and
 * keep drafts private), the webhook end point as onPost, and the draft preview routes as onGet. The types are
 * structural: nothing of Qwik is imported.
 *
 *   // src/routes/[...path]/index.tsx
 *   export const usePage = routeLoader$((ev) => exponentialQuery(ev, client, PAGE, { alias: ev.params.path }, { cdn: 'cloudflare' }));
 *
 *   // src/routes/api/revalidate/index.ts
 *   export const onPost = onPostWebhook({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!, invalidate: (tags) => cdn.purgeTags(tags) });
 */

import {
  CacheTagOverflowError,
  PREVIEW_COOKIE,
  cdnCacheTagHeaders,
  createPreviewExitHandler,
  createPreviewHandler,
  createWebhookReceiver,
  readCookie,
  webhookResponse,
  type CdnName,
  type ExponentialClient,
  type PreviewHandlerOptions,
  type TypedDocument,
  type WebhookReceiverOptions,
} from '@exponentialcms/client';

/** What the helpers read of Qwik City's RequestEvent (and RequestEventLoader). */
export interface RequestEventLike {
  request: Request;
  /** The response headers. */
  headers: Headers;
  /** Qwik's cookie store (read for the preview cookie; the Cookie header of the request is the fallback). */
  cookie?: { get(name: string): { value: string } | null | undefined };
  params?: Record<string, string>;
}

/** What the route handlers call: Qwik's send(Response). */
export interface RequestEventSendLike {
  request: Request;
  send(response: Response): void;
}

export type RequestHandlerLike = (ev: RequestEventSendLike) => Promise<void>;

export interface QwikQueryOptions {
  /** The CDN whose tag header is written (default exponential: X-Exponential-Cache-Tags; cloudflare: Cache-Tag). */
  cdn?: CdnName;
  /** Put in front of every tag (several sites in one CDN zone). */
  prefix?: string;
  /** The preview cookie (default exp_preview). */
  previewCookie?: string;
  /** The document that reads the draft while the preview cookie is there; it gets the variables plus `token`. */
  previewDocument?: string;
  /** Seconds a page may be cached when its tags do not fit into one header (default 60). */
  fallbackMaxAge?: number;
}

const PRIVATE = 'private, no-store';
const TOKEN = /^[\w.-]{1,4096}$/;
/** Headers through which Qwik's cacheControl() and the CDNs set shared caching: removed on a draft. */
const SHARED_CACHE_HEADERS = ['CDN-Cache-Control', 'Vercel-CDN-Cache-Control', 'Netlify-CDN-Cache-Control', 'Surrogate-Control'];

function tagHeaderName(cdn: CdnName): string {
  return Object.keys(cdnCacheTagHeaders(['ez-all'], cdn))[0] ?? 'X-Exponential-Cache-Tags';
}

function previewCookieOf(ev: RequestEventLike, name: string): string | undefined {
  const fromStore = ev.cookie?.get(name)?.value;
  return fromStore ?? readCookie(ev.request.headers.get('Cookie'), name);
}

/**
 * Runs a query in a routeLoader$ (or onGet) and returns its data. The page gets the purge tags of the answer in the tag
 * header of the CDN, joined with tags set before. With the preview cookie, it runs `previewDocument` with the
 * variables plus `token` (a GraphQL variable) and the page gets `Cache-Control: private, no-store`, no tags, and no
 * CDN-Cache-Control.
 *
 *   export const usePage = routeLoader$((ev) =>
 *     exponentialQuery(ev, client, PAGE, { alias: ev.params.path }, { cdn: 'cloudflare', previewDocument: PREVIEW }));
 */
export async function exponentialQuery<TData = unknown, TVariables extends Record<string, unknown> = Record<string, unknown>>(
  ev: RequestEventLike,
  client: Pick<ExponentialClient, 'execute'>,
  document: TypedDocument<TData, TVariables> | string,
  variables?: TVariables,
  options: QwikQueryOptions = {},
): Promise<TData> {
  const cdn = options.cdn ?? 'exponential';
  const name = tagHeaderName(cdn);
  const cookie = previewCookieOf(ev, options.previewCookie ?? PREVIEW_COOKIE);
  if (cookie !== undefined) {
    ev.headers.set('Cache-Control', PRIVATE);
    ev.headers.delete(name);
    for (const header of SHARED_CACHE_HEADERS) ev.headers.delete(header);
    const result =
      options.previewDocument !== undefined && TOKEN.test(cookie)
        ? await client.execute<TData>(options.previewDocument, { ...(variables ?? {}), token: cookie })
        : await client.execute<TData, TVariables>(document, variables);
    return result.data;
  }
  const result = await client.execute<TData, TVariables>(document, variables);
  if (/\b(private|no-store)\b/i.test(ev.headers.get('Cache-Control') ?? '')) {
    // a page kept out of shared caches has nothing to purge there
    return result.data;
  }
  const before = (ev.headers.get(name) ?? '').split(/[\s,]+/).filter(Boolean);
  try {
    const added = Object.values(cdnCacheTagHeaders(result.cacheTags, cdn, options.prefix ?? ''))[0]?.split(/[\s,]+/) ?? [];
    for (const [header, value] of Object.entries(cdnCacheTagHeaders([...before, ...added], cdn))) ev.headers.set(header, value);
  } catch (error) {
    if (!(error instanceof CacheTagOverflowError)) throw error;
    ev.headers.delete(name);
    ev.headers.set('Cache-Control', `public, max-age=${Math.max(0, Math.floor(options.fallbackMaxAge ?? 60))}`);
    for (const header of SHARED_CACHE_HEADERS) ev.headers.delete(header);
  }
  return result.data;
}

/** The default limit of a webhook body: 1 MB. */
export const DEFAULT_BODY_LIMIT = 1_048_576;

async function readLimited(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > limit) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function plain(status: number, text: string): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}

/**
 * The onPost handler of Exponential's webhooks: reads the body raw (at most 1 MB, 413 beyond), checks the signature
 * and hands the cache tags of the event to `invalidate`; sends 204, or 401 for a forged or stale event.
 *
 *   // src/routes/api/revalidate/index.ts
 *   export const onPost = onPostWebhook({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!,
 *                                         invalidate: (tags) => cdn.purgeTags(tags) });
 */
export function onPostWebhook(options: WebhookReceiverOptions & { limitBytes?: number }): RequestHandlerLike {
  const receive = createWebhookReceiver(options);
  const limit = options.limitBytes ?? DEFAULT_BODY_LIMIT;
  return async (ev) => {
    const request = ev.request;
    if (request.method !== 'POST') {
      ev.send(webhookResponse({ status: 405, reason: 'POST only' }));
      return;
    }
    if (request.bodyUsed) {
      ev.send(plain(500, 'the request body was read before the webhook handler'));
      return;
    }
    const body = await readLimited(request, limit);
    if (body === null) {
      ev.send(plain(413, `the request body is larger than ${limit} bytes`));
      return;
    }
    ev.send(webhookResponse(await receive(new Request(request.url, { method: 'POST', headers: request.headers, body }))));
  };
}

/**
 * The onGet handler of the preview route: /api/preview?token=<preview token>&to=/path. It checks the token with the
 * site, keeps it in an HttpOnly cookie and redirects to a path of this site only.
 *
 *   // src/routes/api/preview/index.ts
 *   export const onGet = onGetPreview({ client });
 */
export function onGetPreview(options: PreviewHandlerOptions): RequestHandlerLike {
  const handle = createPreviewHandler(options);
  return async (ev) => {
    ev.send(await handle(ev.request));
  };
}

/**
 * The onGet handler that ends a preview: drops the cookie and redirects to a path of this site.
 *
 *   // src/routes/api/preview/exit/index.ts
 *   export const onGet = onGetPreviewExit();
 */
export function onGetPreviewExit(options: { cookieName?: string; path?: string } = {}): RequestHandlerLike {
  const handle = createPreviewExitHandler(options);
  return async (ev) => {
    ev.send(handle(ev.request));
  };
}
