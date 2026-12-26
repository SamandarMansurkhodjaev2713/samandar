// node lab/shots.mjs [сцена|og ...]: картинки для браузеров без 3D (public/still) и для соцсетей (public/og). Только через lock.sh.
import { mkdirSync, writeFileSync } from 'node:fs'; import { createServer } from 'vite'; import { chromium } from '@playwright/test'; import { render, ogFile } from '../scripts/pages.mjs';
const only = process.argv.slice(2), root = new URL('../', import.meta.url).pathname, s = await createServer({ configFile: root + 'vite.config.ts', logLevel: 'error', server: { port: 0, host: '127.0.0.1' } }); await s.listen(); const u = s.resolvedUrls.local[0];
for (const d of ['still', 'og']) mkdirSync(`${root}public/${d}`, { recursive: true });
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const open = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'no-preference' }); await c.addInitScript(() => sessionStorage.setItem('samandar:intro', '1')); return c.newPage(); };
const go = async (p, path, ms) => { await p.goto(u + path); await p.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 }); await p.waitForTimeout(ms); };
const webp = async (p, png, w, h, q) => Buffer.from((await p.evaluate(async ([d, w, h, q]) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); return c.toDataURL('image/webp', q); }, [png.toString('base64'), w, h, q])).split(',')[1], 'base64');
const all = [...(await render('ru')), ...(await render('en'))];
if (!only.length || only.some((x) => x !== 'og')) {
  const p = await open(1600, 900), done = new Set(), take = async (id) => { if (done.has(id) || (only.length && !only.includes(id))) return; done.add(id); await p.addStyleTag({ content: '#main,.nav,.nav *,.foot,#scrim,.lift,#cur{visibility:hidden!important}' }); await p.waitForTimeout(1800); writeFileSync(`${root}public/still/${id}.webp`, await webp(p, await p.screenshot(), 1600, 900, 0.8)); console.log(id); };
  await go(p, '', 14000); for (const id of await p.evaluate(() => [...new Set(world.track.stops.map((s) => s.id))])) { await p.evaluate((id) => { const t = world.track.stops.find((s) => s.id === id); scrollTo(0, t.a + (t.b - t.a) * 0.5); world.scroll(scrollY, true); }, id); await take(id); }
  for (const { page } of all) if (!done.has(page.scene) && page.path.startsWith('/works/')) { await go(p, page.path.slice(1), 6000); await take(page.scene); }
  await go(p, 'services/', 9000); await p.evaluate(() => { const t = world.track.stops.filter((s) => s.id === 'services')[5]; scrollTo(0, t.a); world.scroll(scrollY, true); }); await take('server');
}
if (!only.length || only.includes('og')) { const p = await open(1200, 630); for (const { file, lang, page } of all) { if (page.hidden) continue; await go(p, file.replace('index.html', ''), 4500); await p.addStyleTag({ content: '.nav nav,.nav .lg,.nav .mb,.nav .snd,.where,.lift,.vend{visibility:hidden!important}' }); await p.waitForTimeout(400); writeFileSync(`${root}public${ogFile(lang, page.path)}`, await p.screenshot({ type: 'jpeg', quality: 82 })); } console.log('og готовы'); }
await b.close(); await s.close(); process.exit(0);
