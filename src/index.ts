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
  PREVIEW_COOKIE,
  applyCacheTags,
  createPreviewExitHandler,
  createPreviewHandler,
  createWebhookReceiver,
  makePrivate,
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
  /**
   * Cache-Control when the tags do not fit into one header (default no-store: nothing caches a page a purge cannot
   * reach). Give e.g. 'public, max-age=60' only if a minute of stale content is acceptable.
   */
  overflowCacheControl?: string;
}

const TOKEN = /^[\w.-]{1,4096}$/;

function previewCookieOf(ev: RequestEventLike, name: string): string | undefined {
  const fromStore = ev.cookie?.get(name)?.value;
  return fromStore ?? readCookie(ev.request.headers.get('Cookie'), name);
}

/**
 * Runs a query in a routeLoader$ (or onGet) and returns its data. The page gets the purge tags of the answer in the tag
 * header of the CDN by the rules of applyCacheTags: joined with the tags of other loaders (loaders running in parallel
 * share ev.headers, so none loses the other's tags), none on a private or cookie-setting page, and no-store when they
 * do not fit into one header. With the preview cookie, it runs `previewDocument` with the variables plus `token` (a
 * GraphQL variable) and the page is made private (makePrivate): private, no-store, no tag header, no CDN cache header,
 * Vary: Cookie.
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
  const cookie = previewCookieOf(ev, options.previewCookie ?? PREVIEW_COOKIE);
  if (cookie !== undefined) {
    makePrivate(ev.headers);
    const result =
      options.previewDocument !== undefined && TOKEN.test(cookie)
        ? await client.execute<TData>(options.previewDocument, { ...(variables ?? {}), token: cookie })
        : await client.execute<TData, TVariables>(document, variables);
    // a loader that ran in between must not have made the draft public again
    makePrivate(ev.headers);
    return result.data;
  }
  const result = await client.execute<TData, TVariables>(document, variables);
  const applyOptions: { cdn: CdnName; prefix?: string; overflowCacheControl?: string } = { cdn: options.cdn ?? 'exponential' };
  if (options.prefix !== undefined) applyOptions.prefix = options.prefix;
  if (options.overflowCacheControl !== undefined) applyOptions.overflowCacheControl = options.overflowCacheControl;
  applyCacheTags(ev.headers, result.cacheTags, applyOptions);
  return result.data;
}

/** The default limit of a webhook body: 1 MB. */
export const DEFAULT_BODY_LIMIT = 1_048_576;

function plain(status: number, text: string, extra: Record<string, string> = {}): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}

/**
 * The onPost handler of Exponential's webhooks: reads the body raw (at most `limitBytes`, 1 MB by default, checked
 * when the handler is built; 413 beyond), checks the signature over those bytes and hands the cache tags of the event
 * to `invalidate`; sends 204, or 401 for a forged or stale event, 405 with Allow: POST for other methods.
 *
 *   // src/routes/api/revalidate/index.ts
 *   export const onPost = onPostWebhook({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!,
 *                                         invalidate: (tags) => cdn.purgeTags(tags) });
 */
export function onPostWebhook(options: WebhookReceiverOptions & { limitBytes?: number }): RequestHandlerLike {
  const limit = options.limitBytes ?? DEFAULT_BODY_LIMIT;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new TypeError('limitBytes is a positive integer number of bytes');
  }
  const receive = createWebhookReceiver({ ...options, maxBodyBytes: limit });
  return async (ev) => {
    const request = ev.request;
    if (request.method !== 'POST') {
      ev.send(plain(405, 'POST only', { Allow: 'POST' }));
      return;
    }
    if (request.bodyUsed) {
      ev.send(plain(500, 'the request body was read before the webhook handler'));
      return;
    }
    ev.send(webhookResponse(await receive(request)));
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
