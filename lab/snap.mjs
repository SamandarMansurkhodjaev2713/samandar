// node lab/snap.mjs <папка> имя=запрос ... : кадры лаборатории
import { createServer } from 'vite'; import { chromium } from '@playwright/test';
const [dir, ...a] = process.argv.slice(2), s = await createServer({ root: new URL('..', import.meta.url).pathname, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } }); await s.listen(); const u = s.resolvedUrls.local[0];
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const x of a) { const i = x.indexOf('='), n = x.slice(0, i), [pg, qs] = x.slice(i + 1).split('?'), p = await b.newPage({ viewport: { width: +(process.env.VW ?? 1890), height: +(process.env.VH ?? 1038) } }); p.on('console', (m) => console.log(n, m.text())); p.on('pageerror', (e) => console.log(n, 'ERR', e.message)); await p.goto(`${u}lab/${pg}.html?${qs ?? ''}`); await p.waitForFunction(() => document.title === 'ok', null, { timeout: 60000 }); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/${n}.png` }); await p.close(); }
await b.close(); await s.close();
