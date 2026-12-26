// node lab/site.mjs <папка> имя=путь[@сцена:доля|@px:число][!код] ... : кадры настоящего сайта. VW, VH, MOB=1, INTRO=1
import { createServer } from 'vite'; import { chromium, devices } from '@playwright/test';
const [dir, ...a] = process.argv.slice(2), s = await createServer({ configFile: new URL('../vite.config.ts', import.meta.url).pathname, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } }); await s.listen(); const u = s.resolvedUrls.local[0];
const b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }), mob = process.env.MOB;
const ctx = await b.newContext(mob ? { ...devices['iPhone 14'], viewport: { width: +(process.env.VW ?? 390), height: +(process.env.VH ?? 844) }, deviceScaleFactor: 2, defaultBrowserType: undefined } : { viewport: { width: +(process.env.VW ?? 1512), height: +(process.env.VH ?? 830) }, deviceScaleFactor: +(process.env.DPR ?? 1) });
if (!process.env.INTRO) await ctx.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
let p, was = '';
for (const x of a) {
  const i = x.indexOf('='), n = x.slice(0, i), [head, strip] = x.slice(i + 1).split('~'), [rest, code] = head.split('!'), [path, at] = rest.split('@');
  if (!p || path !== was) { await p?.close(); p = await ctx.newPage(); p.on('console', (m) => { if (!/vite|GL Driver|GPU stall/.test(m.text())) console.log(n, m.type(), m.text().slice(0, 400)); }); p.on('pageerror', (e) => console.log(n, 'ОШИБКА', e.stack.slice(0, 600))); p.on('response', (r) => { if (r.status() >= 400) console.log(n, r.status(), r.url()); }); await p.goto(u + path); if (process.env.INTRO) { for (let q = 0; q < +process.env.INTRO; q++) { await p.screenshot({ path: `${dir}/${n}${q}.png` }); await p.waitForTimeout(+(process.env.STEP ?? 300)); } } await p.waitForFunction(() => document.documentElement.classList.contains('ready') || document.documentElement.classList.contains('flat'), null, { timeout: 60000 }); await p.waitForTimeout(+(process.env.LOAD ?? 3500)); was = path; }
  if (at) await p.evaluate(([id, k]) => { const w = window.world; let y = +k; if (id !== 'px') { const t = w.track.stops.find((s) => s.id === id), n = w.track.stops[w.track.stops.indexOf(t) + 1]; y = +k <= 1 ? t.a + (t.b - t.a) * k : t.b + (n.a - t.b) * (k - 1); } scrollTo(0, y); w.scroll(scrollY, true); }, at.split(':'));
  if (strip && process.env.RATE) await p.evaluate((k) => { const w = window.world, f = w.frame.bind(w); w.frame = (dt) => f(dt * k); }, +process.env.RATE);
  if (code) await p.evaluate(code);
  if (strip) { const [k, step] = strip.split(':').map(Number); for (let q = 0; q < k; q++) { await p.waitForTimeout(step); await p.screenshot({ path: `${dir}/${n}${q}.png` }); } continue; }
  await p.waitForTimeout(+(process.env.WAIT ?? 1500)); await p.screenshot({ path: `${dir}/${n}.png` });
}
await b.close(); await s.close();
