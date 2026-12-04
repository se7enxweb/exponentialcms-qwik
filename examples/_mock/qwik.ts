/**
 * A stand-in for Qwik City's RequestEvent, for the examples: the request, the response headers, a cookie store, the
 * route parameters and send(). It has exactly what @exponentialcms/qwik reads, so the examples run in Node without
 * Qwik. In an app, Qwik City passes the real event to routeLoader$, onGet and onPost.
 */
export interface FakeEvent {
  request: Request;
  headers: Headers;
  cookie: { get(name: string): { value: string } | null };
  params: Record<string, string>;
  send(response: Response): void;
  /** The responses passed to send(). */
  sent: Response[];
}

export function requestEvent(
  url: string,
  init: RequestInit & { cookies?: Record<string, string>; params?: Record<string, string>; cacheControl?: string } = {},
): FakeEvent {
  const { cookies = {}, params = {}, cacheControl, ...requestInit } = init;
  const sent: Response[] = [];
  const headers = new Headers();
  // what onGet's cacheControl({ ... }) would have set before the loaders run
  if (cacheControl) headers.set('Cache-Control', cacheControl);
  return {
    request: new Request(url, requestInit),
    headers,
    cookie: { get: (name) => (Object.prototype.hasOwnProperty.call(cookies, name) ? { value: cookies[name] ?? '' } : null) },
    params,
    send: (response) => void sent.push(response),
    sent,
  };
}
