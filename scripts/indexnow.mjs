// Сообщает Bing, Яндексу и другим участникам IndexNow о страницах, чей текст сменился. Только для настоящего домена.
//   SITE_URL=https://пример.uz node scripts/indexnow.mjs [--all] [--dry]
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import process, { argv, env, stdout } from 'node:process';

const root = resolve(import.meta.dirname, '..'),
  site = new URL(env.SITE_URL ?? '').href.replace(/\/+$/, '');
const key = (await readdir(`${root}/public`)).find((f) => /^[0-9a-f]{32}\.txt$/.test(f))?.slice(0, 32),
  xml = await readFile(`${root}/public/sitemap.xml`, 'utf8'),
  since = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const urls = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>.*?<lastmod>([^<]+)</g)].filter(([, , day]) => argv.includes('--all') || day >= since).map(([, u]) => u);
if (!key || urls.some((u) => !u.startsWith(site))) throw new Error('Нет ключа или карта сайта собрана для другого адреса');
stdout.write(`Страниц: ${urls.length}\n`);
if (urls.length && !argv.includes('--dry')) {
  const r = await globalThis.fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(site).host, key, keyLocation: `${site}/${key}.txt`, urlList: urls }),
  });
  stdout.write(`Ответ: ${r.status}\n`);
  if (!r.ok) process.exitCode = 1;
}
