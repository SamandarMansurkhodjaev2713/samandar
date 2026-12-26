// node lab/contrast.mjs [--mobile] [путь ...]: сравнивает цвет букв с настоящими пикселями под ними, в том числе поверх 3D. Только через lock.sh.
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
const args = process.argv.slice(2),
  phone = args.includes('--mobile'),
  root = new URL('../', import.meta.url).pathname;
let paths = args.filter((a) => !a.startsWith('--'));
if (!paths.length) paths = ['', 'works/', 'works/klawis/', 'works/wedding-invitations/', 'services/', 'about/', 'questions/', 'contact/', '404.html'];
paths = paths.map((p) => (p === '/' ? '' : p));
const s = await createServer({ configFile: root + 'vite.config.ts', logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await s.listen();
const u = s.resolvedUrls.local[0],
  b = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }),
  c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1512, height: 830 } });
await c.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
const p = await c.newPage(),
  bad = new Map();
let seen = 0;
for (const path of paths) {
  await p.goto(u + path);
  await p.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 60000 });
  await p.waitForTimeout(path ? 5000 : 14000);
  const n = await p.evaluate(() => Math.ceil((document.documentElement.scrollHeight - innerHeight) / (innerHeight * 0.6)));
  for (let i = 0; i <= n; i++) {
    await p.evaluate((y) => scrollTo({ top: y * innerHeight * 0.6, behavior: 'instant' }), i);
    await p.waitForTimeout(1700);
    const list = await p.evaluate(() => {
      const out = [],
        w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let t = w.nextNode(); t; t = w.nextNode()) {
        const el = t.parentElement,
          text = t.textContent.trim();
        if (!text || !el || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('.sr,.skip,[aria-hidden=true],[inert]')) continue;
        let a = 1;
        for (let e = el; e; e = e.parentElement) a *= +getComputedStyle(e).opacity;
        if (a < 0.45) continue;
        const r = document.createRange();
        r.selectNodeContents(t);
        const cs = getComputedStyle(el),
          m = cs.color.match(/[\d.]+/g).map(Number);
        for (const q of r.getClientRects()) {
          const x = Math.max(0, q.left),
            y = Math.max(0, q.top),
            X = Math.min(innerWidth, q.right),
            Y = Math.min(innerHeight, q.bottom);
          if (X - x < 6 || Y - y < 6) continue;
          const top = document.elementFromPoint((x + X) / 2, (y + Y) / 2);
          if (top && top !== el && !el.contains(top) && !top.contains(el)) continue;
          out.push({ text: text.slice(0, 40), color: m.slice(0, 3), a: a * (m[3] ?? 1), size: parseFloat(cs.fontSize), bold: +cs.fontWeight >= 700, r: [x, y, X - x, Y - y].map(Math.round) });
        }
      }
      const st = document.createElement('style');
      st.id = 'noink';
      st.textContent = '*,*:before,*:after{transition:none!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}#cur{display:none!important}';
      document.head.append(st);
      return out;
    });
    const png = (await p.screenshot()).toString('base64');
    const res = await p.evaluate(
      async ([d, list]) => {
        document.getElementById('noink')?.remove();
        const im = new Image();
        im.src = `data:image/png;base64,${d}`;
        await im.decode();
        const cv = document.createElement('canvas');
        cv.width = im.width;
        cv.height = im.height;
        const g = cv.getContext('2d', { willReadFrequently: true }),
          k = im.width / innerWidth;
        g.drawImage(im, 0, 0);
        const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
          lum = (r, gr, b) => 0.2126 * lin(r) + 0.7152 * lin(gr) + 0.0722 * lin(b);
        return list.map((o) => {
          const [x, y, w, h] = o.r.map((v) => Math.round(v * k)),
            px = g.getImageData(x, y, Math.max(1, w), Math.max(1, h)).data,
            need = o.size >= 24 || (o.bold && o.size >= 18.66) ? 3 : 4.5,
            all = [];
          for (let i = 0; i < px.length; i += 4 * 3) {
            const bg = [px[i], px[i + 1], px[i + 2]],
              fg = o.color.map((v, j) => v * o.a + bg[j] * (1 - o.a)),
              A = lum(...bg),
              B = lum(...fg);
            all.push((Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05));
          }
          all.sort((a, b) => a - b);
          return { ...o, need, low: all[Math.floor(all.length * 0.1)] };
        });
      },
      [png, list],
    );
    seen += res.length;
    if (process.env.SHOTS && res.some((o) => o.low < o.need)) writeFileSync(`${process.env.SHOTS}/${path.replaceAll('/', '_')}${i}.png`, Buffer.from(png, 'base64'));
    for (const o of res)
      if (o.low < o.need) {
        const key = `${path || 'главная'} «${o.text}»`,
          was = bad.get(key);
        if (!was || was.low > o.low) bad.set(key, { ...o, at: i });
      }
  }
}
for (const [k, o] of [...bad].sort((a, b) => a[1].low - b[1].low)) console.log(`${o.low.toFixed(2)} из ${o.need} · ${k} · ${Math.round(o.size)} px, непрозрачность ${o.a.toFixed(2)}, шаг ${o.at}`);
console.log(`${phone ? 'телефон' : 'компьютер'}: строк проверено ${seen}, ниже нормы ${bad.size}`);
await b.close();
await s.close();
process.exit(0);
