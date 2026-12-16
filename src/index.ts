/**
 * @exponentialcms/qwik: the Exponential CMS in Qwik City. Queries in routeLoader$ that tag the page for the CDN (and
 * keep drafts private), the webhook end point as onPost, the draft preview routes as onGet, and the components
 * RichText and ExpImage. The request event types are structural; only the components import @builder.io/qwik.
 *
 *   // src/routes/[...path]/index.tsx
 *   export const usePage = routeLoader$((ev) => exponentialQuery(ev, client, PAGE, { alias: ev.params.path }, { cdn: 'cloudflare' }));
 *
 *   // src/routes/api/revalidate/index.ts
 *   export const onPost = onPostWebhook({ secret: process.env.EXPONENTIAL_WEBHOOK_SECRET!, invalidate: (tags) => cdn.purgeTags(tags) });
 */

export { ExpImage, RichText } from './components.js';
export type { ExpImageProps, RichTextComponents, RichTextProps } from './components.js';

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

/**
 * What `exponentialQuery()` reads of Qwik City's `RequestEvent` (and `RequestEventLoader`): the request, the
 * response headers, the cookie store and the route parameters. The type is structural, so Qwik is not a dependency:
 * the event a `routeLoader$`, `onGet` or `onRequest` receives fits as it is.
 *
 * @example
 * ```ts
 * import type { RequestEventLike } from '@exponentialcms/qwik';
 *
 * // a stand-in for tests: what Qwik City passes to a loader
 * const ev: RequestEventLike = {
 *   request: new Request('https://www.example.com/news'),
 *   headers: new Headers({ 'Cache-Control': 'public, s-maxage=3600' }),
 *   cookie: { get: () => null },
 *   params: { path: 'news' },
 * };
 * ```
 */
export interface RequestEventLike {
  request: Request;
  /** The response headers. */
  headers: Headers;
  /** Qwik's cookie store (read for the preview cookie; the Cookie header of the request is the fallback). */
  cookie?: { get(name: string): { value: string } | null | undefined };
  params?: Record<string, string>;
}

/**
 * What the route handlers (`onPostWebhook`, `onGetPreview`, `onGetPreviewExit`) use of Qwik City's
 * `RequestEvent`: the request, and `send(Response)`, which ends the request with that response.
 *
 * @example
 * ```ts
 * import type { RequestEventSendLike } from '@exponentialcms/qwik';
 *
 * const sent: Response[] = [];
 * const ev: RequestEventSendLike = {
 *   request: new Request('https://www.example.com/api/preview/exit'),
 *   send: (response) => void sent.push(response),
 * };
 * ```
 */
export interface RequestEventSendLike {
  request: Request;
  send(response: Response): void;
}

/**
 * A route handler as Qwik City calls it: `onGet`, `onPost` and the others take the request event and return a
 * promise. Every handler of this package has this type.
 *
 * @example
 * ```ts
 * import { onGetPreviewExit, type RequestHandlerLike } from '@exponentialcms/qwik';
 *
 * // src/routes/api/preview/exit/index.ts
 * export const onGet: RequestHandlerLike = onGetPreviewExit();
 * ```
 */
export type RequestHandlerLike = (ev: RequestEventSendLike) => Promise<void>;

/**
 * The options of `exponentialQuery()`: which CDN tag header to write, a tag prefix, the preview cookie and
 * document, and what to do when the tags do not fit into one header.
 *
 * @example
 * ```ts
 * import type { QwikQueryOptions } from '@exponentialcms/qwik';
 *
 * const options: QwikQueryOptions = {
 *   cdn: 'cloudflare',
 *   prefix: 'shop-',
 *   previewCookie: 'exp_preview',
 *   previewDocument: 'query ($alias: String!, $token: String!) { node: preview(token: $token) { name } }',
 *   overflowCacheControl: 'public, max-age=60',
 * };
 * ```
 */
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
 * Runs a query in a `routeLoader$` (or `onGet`) and returns its data, and tags the page for the CDN.
 *
 * Without a preview cookie: the purge tags of the answer go into the CDN's tag header of `ev.headers`, by the rules of
 * the client's `applyCacheTags`: joined with the tags of other loaders (loaders running in parallel share
 * `ev.headers`), none on a page that is private or sets a cookie, and `no-store` (or `overflowCacheControl`) when they do
 * not fit into one header.
 *
 * With the preview cookie (any value): the page is made private (`makePrivate`: `private, no-store`, no tag header, no
 * CDN cache header, `Vary: Cookie`), before and again after the query. When `previewDocument` is set and the cookie is
 * a well-formed token, that document runs with the variables plus `token`; otherwise the normal document runs.
 *
 * Errors of the client (`ExponentialError`) are thrown as they are: the loader fails unless you catch them.
 *
 * @param ev - The request event of the loader.
 * @param client - A client of the site (only `execute` is used).
 * @param document - The query.
 * @param variables - Its variables.
 * @param options - See {@link QwikQueryOptions}.
 * @returns The data of the answer.
 *
 * @example
 * ```ts
 * import { createClient } from '@exponentialcms/client';
 * import { exponentialQuery, type RequestEventLike } from '@exponentialcms/qwik';
 *
 * const client = createClient({ url: 'https://cms.example.com', siteaccess: 'site' });
 * const PAGE = 'query ($alias: String!) { node(urlAlias: $alias) { name } }';
 *
 * // export const usePage = routeLoader$((ev) => load(ev));
 * export function load(ev: RequestEventLike) {
 *   return exponentialQuery<{ node: { name: string } | null }>(ev, client, PAGE, { alias: ev.params?.['path'] ?? '' }, { cdn: 'cloudflare' });
 * }
 * ```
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

/**
 * The default size limit of a webhook body in `onPostWebhook()`: 1 048 576 bytes (1 MiB). A larger body is
 * answered 413 without being read to the end.
 *
 * @example
 * ```ts
 * import { DEFAULT_BODY_LIMIT, onPostWebhook } from '@exponentialcms/qwik';
 *
 * export const onPost = onPostWebhook({
 *   secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
 *   invalidate: () => undefined,
 *   limitBytes: DEFAULT_BODY_LIMIT / 4, // 256 KiB
 * });
 * ```
 */
export const DEFAULT_BODY_LIMIT = 1_048_576;

function plain(status: number, text: string, extra: Record<string, string> = {}): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}

/**
 * The `onPost` handler of Exponential's webhooks. It sends 405 with `Allow: POST` for other methods and 500 when a
 * middleware already read the body; otherwise it hands the request to the client's `createWebhookReceiver`: the body
 * is read raw (at most `limitBytes`, 413 beyond), the signature is checked over those bytes (401 for a forged or stale
 * request), a repeated delivery is answered 200, and the cache tags of the event go to `invalidate`; then 204.
 *
 * An error thrown by `invalidate` is not caught: Qwik answers 500 and Exponential sends the delivery again.
 *
 * @param options - The client's `WebhookReceiverOptions` plus `limitBytes` (default 1 MiB; it replaces `maxBodyBytes`).
 * @throws TypeError when `limitBytes` is not a positive integer, or the secret is empty (when the handler is built).
 *
 * @example
 * ```ts
 * import { onPostWebhook } from '@exponentialcms/qwik';
 *
 * declare const cdn: { purgeTags(tags: string[]): Promise<void> };
 *
 * // src/routes/api/revalidate/index.ts
 * export const onPost = onPostWebhook({
 *   secret: process.env['EXPONENTIAL_WEBHOOK_SECRET'] ?? 'set-me',
 *   invalidate: (tags) => cdn.purgeTags(tags),
 * });
 * ```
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
 * The `onGet` handler of the preview route, `/api/preview?token=<preview token>&to=/path`: the client's
 * `createPreviewHandler`. It checks the token with the site, keeps it in an `HttpOnly` cookie and redirects (307) to a
 * path of this site only; 400 without a well-formed token, 401 when the site refuses it, 503 when the site cannot be
 * asked, 405 for other methods; always `no-store`.
 *
 * @param options - The client's `PreviewHandlerOptions` (`client`, `maxAgeSeconds`, `cookieName`, `secure`, `path`).
 *
 * @example
 * ```ts
 * import { createClient } from '@exponentialcms/client';
 * import { onGetPreview } from '@exponentialcms/qwik';
 *
 * const client = createClient({ url: 'https://cms.example.com' });
 *
 * // src/routes/api/preview/index.ts
 * export const onGet = onGetPreview({ client, maxAgeSeconds: 900 });
 * ```
 */
export function onGetPreview(options: PreviewHandlerOptions): RequestHandlerLike {
  const handle = createPreviewHandler(options);
  return async (ev) => {
    ev.send(await handle(ev.request));
  };
}

/**
 * The `onGet` handler that ends a preview: drops the preview cookie and redirects (307) to `?to=`, a path of this
 * site only (anything else goes to `/`).
 *
 * @param options - `cookieName` and `path`, the same as given to `onGetPreview`.
 *
 * @example
 * ```ts
 * import { onGetPreviewExit } from '@exponentialcms/qwik';
 *
 * // src/routes/api/preview/exit/index.ts
 * export const onGet = onGetPreviewExit();
 * ```
 */
export function onGetPreviewExit(options: { cookieName?: string; path?: string } = {}): RequestHandlerLike {
  const handle = createPreviewExitHandler(options);
  return async (ev) => {
    ev.send(handle(ev.request));
  };
}
