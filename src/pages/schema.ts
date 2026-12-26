/** Разметка schema.org. Адреса полные, один и тот же человек везде под одним @id. */
import type { Text } from '../content/text.ts';
import { links, me } from '../content/site.ts';
import type { Work } from '../content/works.ts';
import type { Ctx } from './types.ts';

const personId = (c: Ctx) => `${c.abs('/', 'ru')}#samandar`;
const siteId = (c: Ctx) => `${c.abs('/', 'ru')}#site`;

export const person = (c: Ctx) => ({
  '@context': 'https://schema.org',
  '@type': 'Person',
  '@id': personId(c),
  name: me.name[c.lang],
  alternateName: c.lang === 'ru' ? me.name.en : me.name.ru,
  jobTitle: me.role[c.lang],
  description: me.brief[c.lang],
  url: c.abs('/'),
  homeLocation: { '@type': 'City', name: me.city[c.lang] },
  knowsLanguage: ['ru', 'uz', 'en'],
  knowsAbout: ['TypeScript', 'React', 'Next.js', 'Three.js', 'Python', 'FastAPI', 'NestJS', 'PostgreSQL', 'Telegram', 'RAG'],
  sameAs: [links.github, links.linkedin, links.telegram],
});

export const website = (c: Ctx) => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': siteId(c),
  name: me.name[c.lang],
  description: me.brief[c.lang],
  url: c.abs('/'),
  inLanguage: c.lang,
  author: { '@id': personId(c) },
});

export const crumbs = (c: Ctx, ...way: [name: string, path: string][]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: ([[me.name[c.lang], '/'], ...way] as [string, string][]).map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: c.abs(path) })),
});

export const creative = (c: Ctx, w: Work) => {
  const same = [w.link?.href, w.code?.href].filter((x): x is string => Boolean(x));
  return {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    '@id': `${c.abs(`/works/${w.slug}/`)}#work`,
    name: w.name,
    headline: w.hook[c.lang],
    description: w.line[c.lang],
    abstract: w.inside[c.lang],
    url: c.abs(`/works/${w.slug}/`),
    creativeWorkStatus: w.state.text[c.lang],
    keywords: w.stack.join(', '),
    inLanguage: c.lang,
    creator: { '@type': 'Person', '@id': personId(c), name: me.name[c.lang] },
    isPartOf: { '@id': siteId(c) },
    ...(same.length ? { sameAs: same } : {}),
  };
};

export const list = (c: Ctx, name: string, all: readonly Work[]) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name,
  numberOfItems: all.length,
  itemListElement: all.map((w, i) => ({ '@type': 'ListItem', position: i + 1, name: w.name, url: c.abs(`/works/${w.slug}/`) })),
});

export const faq = (c: Ctx, all: readonly { q: Text; a: Text }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  inLanguage: c.lang,
  mainEntity: all.map((x) => ({ '@type': 'Question', name: x.q[c.lang], acceptedAnswer: { '@type': 'Answer', text: x.a[c.lang] } })),
});

export const offers = (c: Ctx, name: string, all: readonly { name: Text; short: Text }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'OfferCatalog',
  name,
  itemListElement: all.map((s) => ({ '@type': 'Service', name: s.name[c.lang], description: s.short[c.lang], provider: { '@id': personId(c) } })),
});

/** Внутри <script> нельзя оставить закрывающий тег. */
export const script = (x: object) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`;
