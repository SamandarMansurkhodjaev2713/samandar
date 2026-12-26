// node lab/gallery.mjs <папка> [--mobile]: кадры всей главной и типовых страниц подряд, для просмотра глазами. Только через lock.sh.
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
const dir = process.argv[2],
  phone = process.argv.includes('--mobile'),
  s = await createServer({ configFile: new URL('../vite.config.ts', import.meta.url).pathname, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await s.listen();
const u = s.resolvedUrls.local[0],
  b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }),
  c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1512, height: 830 } });
await c.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
const p = await c.newPage(),
  shot = (n) => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 80 }),
  open = async (path, ms) => {
    await p.goto(u + path);
    await p.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 });
    await p.waitForTimeout(ms);
  };
await open('', 13000);
const ids = await p.evaluate(() => world.track.stops.map((x) => x.id));
for (const [i, id] of ids.entries()) {
  for (const k of id === 'services' ? [0, 0.5, 1] : [0.45]) {
    await p.evaluate(([i, k]) => { const t = world.track.stops[i]; scrollTo({ top: t.a + (t.b - t.a) * k, behavior: 'instant' }); }, [i, k]);
    await p.waitForTimeout(1900);
    await shot(`00-home-${String(i).padStart(2, '0')}-${id}${k === 0.45 ? '' : `-${k}`}`);
  }
}
await p.locator('.mb').click();
await p.waitForTimeout(1600);
await shot('00-home-99-menu');
for (const [n, path] of [['works', 'works/'], ['work-klawis', 'works/klawis/'], ['work-button', 'works/button-erp/'], ['services', 'services/'], ['about', 'about/'], ['questions', 'questions/'], ['contact', 'contact/'], ['404', '404.html'], ['en-about', 'en/about/']]) {
  await open(path, 3500);
  const k = await p.evaluate(() => Math.ceil((document.documentElement.scrollHeight - innerHeight) / (innerHeight * 0.85)));
  for (let i = 0; i <= k; i++) {
    await p.evaluate((i) => scrollTo({ top: i * innerHeight * 0.85, behavior: 'instant' }), i);
    await p.waitForTimeout(1500);
    await shot(`${n}-${String(i).padStart(2, '0')}`);
  }
}
await b.close();
await s.close();
process.exit(0);
