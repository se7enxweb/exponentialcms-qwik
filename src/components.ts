/**
 * The components `RichText` and `ExpImage` for Qwik. They are inline components (plain functions returning JSX, built
 * with `jsx()` of `@builder.io/qwik`), so they need no optimizer pass of their own, render on the server and resume in
 * the browser without code of theirs, and take functions as props (`resolveLink`, `embed`) because nothing of them is
 * serialized. Rich text becomes Qwik elements: no HTML string is ever inserted.
 */

import { Fragment, jsx, type JSXChildren, type JSXNode } from '@builder.io/qwik';
import { imageAttributes, type ImageValueLike } from '@exponentialcms/client';
import { hrefFromLinks, parseRichText, safeHref, type Block, type EmbedAttributes, type Inline, type LinkAttributes, type RichTextDocument, type RichTextLink } from '@exponentialcms/richtext';

/**
 * How `RichText` renders what belongs to your site: link addresses, your link component, embedded objects, custom
 * tags, and the heading offset.
 *
 * @example
 * ```ts
 * import type { RichTextComponents } from '@exponentialcms/qwik';
 *
 * export const components: RichTextComponents = {
 *   resolveLink: (l) => (l.nodeId ? `/node/${l.nodeId}` : undefined),
 *   embed: (e) => `embedded object ${e.objectId ?? ''}`,
 *   headingOffset: 1,
 * };
 * ```
 */
export interface RichTextComponents {
  /** The address of a link into the site (url_id, node_id, object_id); undefined: `links`, then its href; null: no link. */
  resolveLink?: (attributes: LinkAttributes) => string | null | undefined;
  /**
   * The links of the field as the GraphQL API answers them (`body { xml links { urlId nodeId objectId href anchor } }`,
   * Exponential 6.0.15 and later): a link `resolveLink` does not resolve takes its address from here.
   */
  links?: readonly RichTextLink[] | null | undefined;
  /** A link element of yours (`Link` of Qwik City); default: <a>. */
  link?: (props: { href: string; target?: string; title?: string; children: JSXChildren }) => JSXChildren;
  /** An embedded object (an image, a video); default: nothing. */
  embed?: (attributes: EmbedAttributes, inline: boolean) => JSXChildren;
  /** A custom tag; default: <div data-custom> or <span data-custom> with its content. */
  custom?: (name: string, attributes: Record<string, string>, children: JSXChildren, inline: boolean) => JSXChildren;
  /** Added to every heading level (the page has its own h1). */
  headingOffset?: number;
}

/**
 * The props of `RichText`: the stored XML (`xml`) or a parsed tree (`document`, which wins), and every option of
 * {@link RichTextComponents}.
 *
 * @example
 * ```ts
 * import { parseRichText } from '@exponentialcms/richtext';
 * import type { RichTextProps } from '@exponentialcms/qwik';
 *
 * const props: RichTextProps = { document: parseRichText('<section><paragraph>Hi</paragraph></section>'), headingOffset: 1 };
 * ```
 */
export interface RichTextProps extends RichTextComponents {
  /** The stored XML (the field xml of RichText); `null`, `undefined` or `''` render nothing. */
  xml?: string | null | undefined;
  document?: RichTextDocument;
}

function el(tag: string, attributes: Record<string, unknown>, children?: JSXChildren[]): JSXNode {
  const props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined) props[name] = value;
  }
  if (children !== undefined) props['children'] = children;
  return jsx(tag as 'div', props);
}

function inline(nodes: Inline[], c: RichTextComponents): JSXChildren[] {
  return nodes.map((node): JSXChildren => {
    switch (node.type) {
      case 'text':
        return node.value;
      case 'strong':
        return el('strong', {}, inline(node.children, c));
      case 'emphasis':
        return el('em', {}, inline(node.children, c));
      case 'break':
        return el('br', {});
      case 'anchor':
        return node.name ? el('a', { id: node.name }) : null;
      case 'link': {
        const children = inline(node.children, c);
        let resolved = c.resolveLink ? c.resolveLink(node.attributes) : undefined;
        if (resolved === undefined) {
          resolved = hrefFromLinks(node.attributes, c.links);
        }
        const raw = resolved === undefined ? (node.attributes.href ?? null) : resolved;
        const href = safeHref(raw && node.attributes.anchor && !raw.includes('#') ? `${raw}#${node.attributes.anchor}` : raw);
        if (href === null) {
          return children;
        }
        const target = node.attributes.target === '_blank' ? '_blank' : undefined;
        const title = node.attributes.title || undefined;
        if (c.link) {
          const props: { href: string; target?: string; title?: string; children: JSXChildren } = { href, children };
          if (target) props.target = target;
          if (title) props.title = title;
          return c.link(props);
        }
        return el('a', { href, target, rel: target ? 'noopener noreferrer' : undefined, title }, children);
      }
      case 'embed':
        return c.embed?.(node.attributes, true) ?? null;
      case 'custom': {
        const children = inline(node.children, c);
        return c.custom ? c.custom(node.name, node.attributes, children, true) : el('span', { 'data-custom': node.name }, children);
      }
    }
  });
}

function blocks(nodes: Block[], c: RichTextComponents): JSXChildren[] {
  return nodes.map((node): JSXChildren => {
    switch (node.type) {
      case 'paragraph':
        return el('p', { class: node.align && /^(left|right|center|justify)$/.test(node.align) ? `text-${node.align}` : undefined }, inline(node.children, c));
      case 'heading': {
        const level = Math.min(6, Math.max(1, node.level + (c.headingOffset ?? 0)));
        return el(`h${level}`, { id: node.anchor }, inline(node.children, c));
      }
      case 'list':
        return el(node.ordered ? 'ol' : 'ul', {}, node.items.map((item) => el('li', {}, blocks(item, c))));
      case 'table':
        return el('table', {}, [
          node.caption ? el('caption', {}, [node.caption]) : null,
          el(
            'tbody',
            {},
            node.rows.map((row) => el('tr', {}, row.map((cell) => el(cell.header ? 'th' : 'td', { colSpan: cell.colspan, rowSpan: cell.rowspan }, blocks(cell.children, c))))),
          ),
        ]);
      case 'literal':
        return el('pre', {}, [node.value]);
      case 'embed':
        return c.embed?.(node.attributes, false) ?? null;
      case 'custom': {
        const children = blocks(node.children, c);
        return c.custom ? c.custom(node.name, node.attributes, children, false) : el('div', { 'data-custom': node.name }, children);
      }
    }
  });
}

/**
 * Renders a rich text (`ezxmltext`) as Qwik elements: no HTML string is ever inserted, so editors' markup cannot
 * inject script. Link addresses pass `safeHref` (`javascript:` and the like become plain text), `target="_blank"`
 * links get `rel="noopener noreferrer"`, embeds and custom tags render through your functions. Malformed XML throws
 * `XmlParseError` while rendering.
 *
 * An inline component: use it inside your `component$` (it renders as part of it), with data of a `routeLoader$`.
 *
 * @param props - See {@link RichTextProps}.
 *
 * @example
 * ```tsx
 * import { component$ } from '@builder.io/qwik';
 * import { RichText } from '@exponentialcms/qwik';
 *
 * export const Body = component$((props: { xml: string | null }) => (
 *   <article>
 *     <RichText xml={props.xml} headingOffset={1} resolveLink={(l) => (l.nodeId ? `/node/${l.nodeId}` : undefined)} />
 *   </article>
 * ));
 * ```
 */
export function RichText(props: RichTextProps): JSXNode {
  const document = props.document ?? parseRichText(props.xml);
  return jsx(Fragment, { children: blocks(document.children, props) });
}

/**
 * The props of `ExpImage`.
 *
 * @example
 * ```ts
 * import type { ExpImageProps } from '@exponentialcms/qwik';
 *
 * const props: ExpImageProps = { image: null, alias: 'medium', srcSetAliases: ['small', 'medium', 'large'], sizes: '50vw', loading: 'eager', class: 'hero', alt: 'Photo' };
 * ```
 */
export interface ExpImageProps {
  /** The `Image` value of the query (`alt`, `variations { alias url width height }`), or nothing. */
  image: ImageValueLike | null | undefined;
  /** The alias to show (one of the variations asked for). */
  alias: string;
  /** Aliases for srcset, by width (the variations asked for). */
  srcSetAliases?: string[];
  sizes?: string;
  class?: string;
  loading?: 'lazy' | 'eager';
  /** Alternative text when the image has none (default ''). */
  alt?: string;
}

/**
 * An `<img>` of one image alias, with its width and height, a `srcset` of other aliases by width, `loading="lazy"`
 * (unless you say `eager`) and `decoding="async"`. Renders nothing when the alias was not asked for or its address is
 * not safe (`javascript:`, `data:`, `//other-host`). Built on `imageAttributes()` of `@exponentialcms/client`. An
 * inline component, like {@link RichText}.
 *
 * @param props - See {@link ExpImageProps}.
 *
 * @example
 * ```tsx
 * import { component$ } from '@builder.io/qwik';
 * import type { ImageValueLike } from '@exponentialcms/client';
 * import { ExpImage } from '@exponentialcms/qwik';
 *
 * export const Teaser = component$((props: { image: ImageValueLike | null }) => (
 *   <ExpImage image={props.image} alias="medium" srcSetAliases={['small', 'medium', 'large']} sizes="(min-width: 800px) 50vw, 100vw" />
 * ));
 * ```
 */
export function ExpImage(props: ExpImageProps): JSXNode | null {
  const options: { srcSetAliases?: string[]; sizes?: string; alt?: string } = {};
  if (props.srcSetAliases !== undefined) options.srcSetAliases = props.srcSetAliases;
  if (props.sizes !== undefined) options.sizes = props.sizes;
  if (props.alt !== undefined) options.alt = props.alt;
  const a = imageAttributes(props.image, props.alias, options);
  if (!a) {
    return null;
  }
  return el('img', { ...a, class: props.class, loading: props.loading ?? 'lazy', decoding: 'async' });
}
