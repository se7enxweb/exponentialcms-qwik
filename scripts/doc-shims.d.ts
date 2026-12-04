// Type stand-ins for the documentation's code blocks: Qwik and Qwik City are not installed in this repository, so the
// parts of their APIs the docs use are declared here, close to their real signatures. Nothing here is shipped.

declare module '@builder.io/qwik/jsx-runtime' {
  export namespace JSX {
    interface IntrinsicElements {
      [name: string]: Record<string, unknown>;
    }
    type Element = unknown;
    interface ElementChildrenAttribute {
      children: unknown;
    }
  }
  export function jsx(type: unknown, props: unknown, key?: unknown): unknown;
  export function jsxs(type: unknown, props: unknown, key?: unknown): unknown;
  export const Fragment: unknown;
}

declare module '@builder.io/qwik' {
  export function component$<P = Record<string, never>>(render: (props: P) => unknown): (props: P) => unknown;
  export function useSignal<T>(initial: T): { value: T };
}

declare module '@builder.io/qwik-city' {
  export interface CacheControlOptions {
    public?: boolean;
    private?: boolean;
    noStore?: boolean;
    maxAge?: number;
    sMaxAge?: number;
    staleWhileRevalidate?: number;
  }
  export interface RequestEventBase {
    request: Request;
    url: URL;
    headers: Headers;
    params: Record<string, string>;
    cookie: { get(name: string): { value: string } | null; set(name: string, value: string, options?: Record<string, unknown>): void };
    env: { get(name: string): string | undefined };
    cacheControl(options: CacheControlOptions | 'no-store' | 'private' | 'immutable'): void;
    error(status: number, message: string): Error;
    redirect(status: number, url: string): Error;
    send(response: Response): void;
    status(code?: number): number;
  }
  export type RequestEvent = RequestEventBase;
  export type RequestEventLoader = RequestEventBase;
  export type RequestHandler = (ev: RequestEvent) => void | Promise<void>;
  export function routeLoader$<T>(loader: (ev: RequestEventLoader) => T | Promise<T>): () => { value: T };
  export function server$<A extends unknown[], R>(fn: (this: RequestEventBase, ...args: A) => R | Promise<R>): (...args: A) => Promise<R>;
}

declare module '~/lib/exponential' {
  import type { ExponentialClient } from '@exponentialcms/client';
  export const client: ExponentialClient;
}
