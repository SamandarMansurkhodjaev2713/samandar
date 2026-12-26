/** Всё, что поиску, соцсетям и ИИ нужно знать о странице. layout.ts вставляет это в <head>. */
import process from 'node:process';
import { SCENES } from '../content/scenes.ts';
import { me } from '../content/site.ts';
import { esc } from './html.ts';
import { graph } from './schema.ts';
import type { Ctx, Page } from './types.ts';

/** Подтверждение сайта в кабинетах поисковиков: коды приходят при сборке, стоят только на главной. */
const PROOF = [
  ['google-site-verification', 'VERIFY_GOOGLE'],
  ['yandex-verification', 'VERIFY_YANDEX'],
  ['msvalidate.01', 'VERIFY_BING'],
] as const;

export const head = (page: Page, c: Ctx): string => {
  const here = c.abs(page.path),
    title = esc(page.title),
    text = esc(page.description),
    alt = SCENES[page.scene === 'pick' ? 'machine' : page.scene]?.[c.lang] ?? page.title;
  const proof = page.path === '/' ? PROOF.flatMap(([name, key]) => (process.env[key] ? [`<meta name="${name}" content="${esc(process.env[key])}">`] : [])) : [];
  const open = [
    // большие картинки и длинные выдержки в выдаче разрешены
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">',
    `<meta name="author" content="${esc(me.name[c.lang])}">`,
    `<link rel="canonical" href="${here}">`,
    `<link rel="alternate" hreflang="ru" href="${c.abs(page.path, 'ru')}">`,
    `<link rel="alternate" hreflang="en" href="${c.abs(page.path, 'en')}">`,
    `<link rel="alternate" hreflang="x-default" href="${c.abs(page.path, 'ru')}">`,
    `<meta property="og:type" content="${page.path === '/about/' ? 'profile' : 'website'}">`,
    `<meta property="og:site_name" content="${esc(me.name[c.lang])}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${text}">`,
    `<meta property="og:url" content="${here}">`,
    `<meta property="og:locale" content="${c.lang === 'ru' ? 'ru_RU' : 'en_US'}">`,
    `<meta property="og:locale:alternate" content="${c.lang === 'ru' ? 'en_US' : 'ru_RU'}">`,
    ...(c.og ? [`<meta property="og:image" content="${c.og}">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', `<meta property="og:image:alt" content="${esc(alt)}">`] : []),
    `<meta name="twitter:card" content="${c.og ? 'summary_large_image' : 'summary'}">`,
    ...proof,
  ];
  return [`<title>${title}</title>`, `<meta name="description" content="${text}">`, ...(page.hidden ? ['<meta name="robots" content="noindex">'] : [...open, graph(page, c)])].join('\n');
};
