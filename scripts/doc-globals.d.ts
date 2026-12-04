// Ambient names the documentation's code blocks may use without setting them up first (scripts/check-doc-blocks.mjs
// type-checks every block with these files). Each stands for something your own application has.
import type { ExponentialClient } from '@exponentialcms/client';

declare global {
  /** A client of your site, as `createClient({ url, siteaccess })` makes it (server code only). */
  const client: ExponentialClient;
  /** Your CDN's purge API (for example the purge functions of @exponentialcms/edge). */
  const cdn: { purgeTags(tags: string[]): Promise<void> };
  /** The Web Request a route of your server received. */
  const request: Request;
}

export {};
