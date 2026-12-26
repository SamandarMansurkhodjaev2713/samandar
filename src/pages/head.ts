/** Всё, что поиску, соцсетям и ИИ нужно знать о странице. layout.ts вставляет это в <head>. */
import { me } from '../content/site.ts';
import { esc } from './html.ts';
import { person, script, website } from './schema.ts';
import type { Ctx, Page } from './types.ts';

export const head = (page: Page, c: Ctx): string => {
  const here = c.abs(page.path),
    title = esc(page.title),
    text = esc(page.description);
  const data = page.path === '/' ? [person(c), website(c), ...page.jsonld] : page.jsonld;
  const open = [
    `<link rel="canonical" href="${here}">`,
    `<link rel="alternate" hreflang="ru" href="${c.abs(page.path, 'ru')}">`,
    `<link rel="alternate" hreflang="en" href="${c.abs(page.path, 'en')}">`,
    `<link rel="alternate" hreflang="x-default" href="${c.abs(page.path, 'ru')}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(me.name[c.lang])}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${text}">`,
    `<meta property="og:url" content="${here}">`,
    `<meta property="og:locale" content="${c.lang === 'ru' ? 'ru_RU' : 'en_US'}">`,
    `<meta property="og:locale:alternate" content="${c.lang === 'ru' ? 'en_US' : 'ru_RU'}">`,
    ...(c.og ? [`<meta property="og:image" content="${c.og}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`] : []),
    `<meta name="twitter:card" content="${c.og ? 'summary_large_image' : 'summary'}">`,
  ];
  return [`<title>${title}</title>`, `<meta name="description" content="${text}">`, ...(page.hidden ? ['<meta name="robots" content="noindex">'] : open), ...data.map(script)].join('\n');
};
