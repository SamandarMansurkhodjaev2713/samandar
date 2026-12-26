// Собирает страницы двух языков в web/ и файлы для поиска в public/.
//   node scripts/pages.mjs                                    адреса на http://localhost
//   SITE_URL=https://пример.uz/папка node scripts/pages.mjs   настоящие адреса
//   node scripts/pages.mjs --check                            то же и проверка текстов и ссылок
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import process, { argv, env, stdout } from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => join(root, ...p);
const load = (...p) => import(pathToFileURL(at(...p)).href);

/** Адрес сайта без косой черты в конце. */
export const site = () => new URL(env.SITE_URL || 'http://localhost').href.replace(/\/+$/, '');

const prefix = (lang, path) => (lang === 'en' ? `/en${path}` : path);
const other = (lang) => (lang === 'en' ? 'ru' : 'en');
/** Где страница лежит на диске: /works/ в works/index.html, /404.html как есть. */
const place = (lang, path) => prefix(lang, path).slice(1) + (path.endsWith('/') ? 'index.html' : '');

/** Ссылки относительные, сайт работает в любой папке. 404 открывается с любого адреса, ей нужны полные пути. */
const linker = (here, base) => {
  if (!here.endsWith('/')) return (to) => base + to;
  const up = '../'.repeat(here.split('/').length - 2);
  return (to) => up + to.slice(1) || './';
};

const context = (lang, path, og) => {
  const home = site(),
    link = linker(prefix(lang, path), new URL(home).pathname.replace(/\/$/, ''));
  return {
    lang,
    url: (to) => link(prefix(lang, to)),
    file: (to) => link(to),
    abs: (to, l = lang) => home + prefix(l, to),
    swap: link(prefix(other(lang), path.endsWith('/') ? path : '/')),
    og: og ? home + og : undefined,
  };
};

/** Картинка для соцсетей: у каждой страницы своя, снята с самой страницы командой npm run shots. */
export const ogFile = (lang, path) => `/og/${lang}${path.replace(/\/$|\.html$/, '').replaceAll('/', '-')}.jpg`;
const picture = (lang, path) => [ogFile(lang, path), `/og/${lang}.jpg`].find((f) => existsSync(at('public', f)));

/** Когда менялся текст страницы: сравниваем с прошлой сборкой, чтобы поиск видел честную дату, а не день выпуска. */
const DATES = at('src', 'content', 'dates.json');
const dates = existsSync(DATES) ? JSON.parse(readFileSync(DATES, 'utf8')) : {};
const dated = (file, page) => {
  const text = `${page.title}\n${page.description}\n${page.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')}`,
    hash = createHash('sha256').update(text).digest('hex').slice(0, 12);
  if (dates[file]?.[0] !== hash) dates[file] = [hash, new Date().toISOString().slice(0, 10)];
  return dates[file][1];
};

/** Все страницы одного языка в виде готового HTML. */
export const render = async (lang) => {
  const { pages } = await load('src/pages/index.ts');
  const { page: home } = await load('src/pages/home.ts');
  const { layout } = await load('src/pages/layout.ts');
  return [home, ...pages].map((make) => {
    const { path } = make(context(lang, '/')),
      c = context(lang, path, picture(lang, path)),
      page = make(c),
      file = place(lang, path);
    if (!page.hidden) c.date = dated(file, page);
    return { file, lang, page, date: c.date, og: c.og, html: layout(page, c) };
  });
};

const sitemap = (all) => {
  const urls = all
    .filter((p) => !p.page.hidden)
    .map((p) => {
      const c = context(p.lang, p.page.path);
      const alt = ['ru', 'en'].map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${c.abs(p.page.path, l)}"/>`).join('');
      return `<url><loc>${c.abs(p.page.path)}</loc>${alt}<xhtml:link rel="alternate" hreflang="x-default" href="${c.abs(p.page.path, 'ru')}"/><lastmod>${p.date}</lastmod>${p.og ? `<image:image><image:loc>${p.og}</image:loc></image:image>` : ''}</url>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`;
};

/** Открыто всем. Роботы ответов и поиска ИИ названы по именам, чтобы разрешение читалось без догадок. */
const ROBOTS = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'Bingbot', 'YandexBot', 'CCBot'];
const robots = () => `User-agent: *\nAllow: /\n\n${ROBOTS.map((r) => `User-agent: ${r}`).join('\n')}\nAllow: /\n\nSitemap: ${site()}/sitemap.xml\n`;

const save = async (file, text) => {
  await mkdir(dirname(file), { recursive: true });
  if (existsSync(file) && (await readFile(file, 'utf8')) === text) return;
  await writeFile(file, text);
};

export const build = async () => {
  const all = [...(await render('ru')), ...(await render('en'))],
    list = at('web', '.pages.json');
  // убираем только то, что сами собрали в прошлый раз
  const before = existsSync(list) ? JSON.parse(await readFile(list, 'utf8')) : [],
    now = all.map((p) => p.file);
  for (const f of before) if (!now.includes(f)) await rm(at('web', f), { force: true });
  for (const p of all) await save(at('web', p.file), p.html);
  await save(list, JSON.stringify(now));
  const { llms, llmsFull } = await load('src/pages/llms.ts');
  await save(at('public', 'sitemap.xml'), sitemap(all));
  await save(DATES, `${JSON.stringify(Object.fromEntries(Object.entries(dates).sort()), null, 2)}\n`);
  await save(at('public', 'robots.txt'), robots());
  await save(at('public', 'llms.txt'), llms(context('ru', '/'), context('en', '/')));
  await save(at('public', 'llms-full.txt'), llmsFull(context('ru', '/'), context('en', '/')));
  return all;
};

const BANNED = /инновацион|уникальн|под ключ|команда профессионал|высококачествен|индивидуальный подход|в кратчайшие сроки|seamless|cutting-edge|world-class|leverage|game-chang/i;

/** Проверка готовых страниц: тире, длина заголовков, повторы, внутренние ссылки и якоря, разметка. */
export const check = (all) => {
  const bad = [],
    files = new Map(all.map((p) => [p.file, p])),
    seen = new Map(),
    path = new URL(site()).pathname.replace(/\/$/, '');
  for (const { file, page, html } of all) {
    const say = (x) => bad.push(`${file}: ${x}`),
      body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ''),
      text = body.replace(/<[^>]+>/g, '\n');
    const words = `${text}\n${[...body.matchAll(/(?:content|aria-label|placeholder|data-[a-z]+)="([^"]*)"/g)].map((m) => m[1]).join('\n')}`;
    for (const m of words.matchAll(/.{0,30}(?:[\u2012-\u2015\u2212]| - ).{0,30}/g)) say(`тире: ${m[0].trim()}`);
    const word = BANNED.exec(words);
    if (word) say(`слово из запрещённых: ${word[0]}`);
    if (page.title.length > 60) say(`title ${page.title.length} знаков`);
    if (page.description.length > 155) say(`description ${page.description.length} знаков`);
    for (const k of ['title', 'description']) {
      if (seen.has(page[k])) say(`${k} повторяет ${seen.get(page[k])}`);
      seen.set(page[k], file);
    }
    if ((body.match(/<h1[\s>]/g) ?? []).length !== 1) say('должен быть один h1');
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
    const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    if (new Set(ids).size !== ids.length) say('повтор id');
    for (const [, href] of body.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) {
      if (/^[a-z]+:/.test(href)) continue;
      const to = new URL(href, `http://x${path}/${file.replace(/index\.html$/, '')}`),
        name = to.pathname.slice(path.length + 1),
        target = files.get(name.endsWith('/') || !name ? `${name}index.html` : name);
      if (!target) say(`ссылка в никуда: ${href}`);
      else if (to.hash && !target.html.includes(`id="${to.hash.slice(1)}"`)) say(`нет якоря ${href}`);
    }
  }
  return bad;
};

if (argv[1] && resolve(argv[1]) === fileURLToPath(import.meta.url)) {
  const all = await build();
  stdout.write(`Страниц: ${all.length}. Адрес сайта: ${site()}\n`);
  if (argv.includes('--check')) {
    const bad = check(all);
    stdout.write(bad.length ? `${bad.join('\n')}\nЗамечаний: ${bad.length}\n` : 'Проверка: ок\n');
    if (bad.length) process.exitCode = 1;
  }
}
