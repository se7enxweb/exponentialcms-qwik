# Documentation of @exponentialcms/qwik

**What this is.** The map of every page about `@exponentialcms/qwik`, the Qwik City integration of the Exponential CMS,
with reading paths per reader. **When to use it.** Start here.

Quick example:

```ts
import { routeLoader$ } from '@builder.io/qwik-city';
import { exponentialQuery } from '@exponentialcms/qwik';

export const usePage = routeLoader$((ev) => exponentialQuery(ev, client, '{ siteaccess { name } }', undefined, { cdn: 'cloudflare' }));
```

## Start here

| You are | Read, in this order |
|---|---|
| **new** to Exponential or Qwik City | [getting-started.md](getting-started.md), [exponential-background.md](exponential-background.md), [examples 01 to 03](../examples/README.md), [glossary.md](glossary.md) |
| **a framework developer** | [loaders.md](loaders.md), [caching.md](caching.md), [previews.md](previews.md), [webhooks.md](webhooks.md), [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md), [testing.md](testing.md) |
| **operations** | [security.md](security.md), [performance.md](performance.md), [troubleshooting.md](troubleshooting.md), [webhooks.md](webhooks.md), [installation.md](installation.md) |
| **a maintainer** | [maintainers.md](maintainers.md), [api-reference.md](api-reference.md), [upgrading.md](upgrading.md) |

## All pages

| Page | Covers |
|---|---|
| [getting-started.md](getting-started.md) | the first hour |
| [installation.md](installation.md) | package managers, compatibility |
| [configuration.md](configuration.md) | every option, with type, default and example |
| [api-reference.md](api-reference.md) | every export, generated from TSDoc |
| [loaders.md](loaders.md) | `exponentialQuery` in depth |
| [previews.md](previews.md) | drafts for editors |
| [webhooks.md](webhooks.md) | the revalidation route |
| [caching.md](caching.md) | tags, private pages, overflow, prefixes |
| [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md) | SSR, SSG, edge adapters, resumability |
| [authentication.md](authentication.md) | which client where |
| [errors-and-retries.md](errors-and-retries.md) | what fails and what to answer |
| [i18n.md](i18n.md) | languages and siteaccesses |
| [testing.md](testing.md) | stand-in events and the mock site |
| [security.md](security.md) | what the package does, what you do |
| [performance.md](performance.md) | costs and the checklist |
| [troubleshooting.md](troubleshooting.md), [faq.md](faq.md) | help |
| [guide.md](guide.md) | the whole package on one page |
| [exponential-background.md](exponential-background.md) | the server: end point, keys, siteaccesses, content model, datatypes, cache tags, events, webhooks |
| [glossary.md](glossary.md), [upgrading.md](upgrading.md), [maintainers.md](maintainers.md) | terms, policy, development |
