import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsx } from '@builder.io/qwik';
import { register } from 'node:module';
import type { ImageValueLike } from '@exponentialcms/client';
import { ExpImage, RichText } from '../src/index.js';

// Outside Vite, two things the Qwik Vite plugin provides are missing: the module '@qwik-client-manifest' (resolved
// here to an empty manifest, as in development) and `import.meta.env` (replaced in Qwik's own files by the values Vite
// defines for a build at the root path).
const MANIFEST_HOOK = `export async function resolve(specifier, context, next) {
  if (specifier === '@qwik-client-manifest') return { url: 'data:text/javascript,export const manifest = undefined;', shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  const result = await next(url, context);
  if (/@builder\\.io\\/qwik\\/dist\\/(server|core)\\.mjs$/.test(url) && result.source) {
    const source = String(result.source).replaceAll('import.meta.env', '({ BASE_URL: "/", DEV: false, TEST: false })');
    return { ...result, source, shortCircuit: true };
  }
  return result;
}`;
register(`data:text/javascript,${encodeURIComponent(MANIFEST_HOOK)}`);
const { renderToString } = await import('@builder.io/qwik/server');

/** The HTML Qwik renders for a tree, without its container element and its comment markers. */
async function html(node: ReturnType<typeof jsx>): Promise<string> {
  const result = await renderToString(jsx('div', { id: 'root', children: node }), { containerTagName: 'section', base: '/build/', qwikLoader: { include: 'never' } });
  const inner = /<div id="root"[^>]*>([\s\S]*)<\/div>/.exec(result.html)?.[1] ?? '';
  return inner.replace(/<!--[\s\S]*?-->/g, '').replace(/ q:key="[^"]*"/g, '');
}

const xml =
  '<?xml version="1.0"?><section><paragraph>A &lt;script&gt; <strong>b</strong> <link node_id="60">node</link> <link href="javascript:x()">bad</link> <link href="https://e.example/" target="_blank">ext</link></paragraph>' +
  '<section><header>T</header><paragraph><embed object_id="5" /></paragraph><paragraph><custom name="factbox">f</custom></paragraph></section></section>';

test('RichText renders Qwik elements: text escaped, unsafe links as text, rel on _blank, embeds and headings', async () => {
  const out = await html(
    jsx(RichText, {
      xml,
      headingOffset: 1,
      resolveLink: (l) => (l.nodeId ? `/node/${l.nodeId}` : undefined),
      embed: (e) => jsx('figure', { 'data-id': String(e.objectId) }),
    }),
  );
  assert.equal(
    out,
    '<p>A &lt;script&gt; <strong>b</strong> <a href="/node/60">node</a> bad <a href="https://e.example/" target="_blank" rel="noopener noreferrer">ext</a></p>' +
      '<h2>T</h2><figure data-id="5"></figure><p><span data-custom="factbox">f</span></p>',
  );
});

test('RichText renders nothing for null, takes addresses from links, and a link function of yours', async () => {
  assert.equal(await html(jsx(RichText, { xml: null })), '');
  const out = await html(
    jsx(RichText, {
      xml: '<section><paragraph><link node_id="7">us</link></paragraph></section>',
      links: [{ urlId: null, nodeId: 7, objectId: null, href: '/about', anchor: null }],
      link: (p) => jsx('a', { href: p.href, 'data-router': '', children: p.children }),
    }),
  );
  assert.equal(out, '<p><a href="/about" data-router="">us</a></p>');
});

test('ExpImage renders an <img> with width, height, srcset, sizes, lazy loading; nothing for an unsafe alias', async () => {
  const image: ImageValueLike = {
    alt: 'Harbour',
    variations: [
      { alias: 'small', url: '/s.jpg', width: 300, height: 200 },
      { alias: 'large', url: '/l.jpg', width: 1200, height: 800 },
      { alias: 'evil', url: 'javascript:alert(1)', width: 900, height: 600 },
    ],
  };
  const out = await html(jsx(ExpImage, { image, alias: 'large', srcSetAliases: ['small', 'large', 'evil'], sizes: '100vw', class: 'hero' }));
  assert.match(out, /^<img [^>]*>$/);
  for (const attribute of ['src="/l.jpg"', 'alt="Harbour"', 'width="1200"', 'height="800"', 'srcset="/s.jpg 300w, /l.jpg 1200w"', 'sizes="100vw"', 'loading="lazy"', 'decoding="async"', 'class="hero"']) {
    assert.ok(out.includes(attribute), `${attribute} in ${out}`);
  }
  assert.doesNotMatch(out, /javascript/);
  assert.equal(await html(jsx(ExpImage, { image, alias: 'evil' })), '');
  assert.equal(await html(jsx(ExpImage, { image: null, alias: 'large' })), '');
});
