import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const files = JSON.parse(readFileSync(new URL('../web/.pages.json', import.meta.url), 'utf8')) as string[];
const list = files.map((f) => `/${f.replace(/index\.html$/, '')}`);

for (const path of list) {
  test(`страница ${path}`, async ({ page }) => {
    const bad: string[] = [];
    page.on('pageerror', (e) => bad.push(e.message));
    page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
    page.on('response', (r) => r.status() >= 400 && !path.includes('404') && bad.push(`${r.status()} ${r.url()}`));
    await page.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
    await page.goto(path);
    await expect(page.locator('html')).toHaveClass(/ready/, { timeout: 60_000 });
    await expect(page.locator('h1')).toHaveCount(1);
    // ничего не торчит за край: проходим страницу целиком
    const wide = await page.evaluate(async () => {
      const out = new Set<string>(),
        w = document.documentElement.clientWidth;
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, document.querySelector('.talk') ? 800 : 60));
        for (const e of document.querySelectorAll<HTMLElement>('main :is(h1,h2,h3,p,a,li,button,input,dd,dt), .nav a, .foot :is(p,a)')) {
          const r = e.getBoundingClientRect();
          if (r.width && r.bottom > 0 && r.top < innerHeight && (r.right > w + 1 || r.left < -1) && !e.closest('.sr') && !e.classList.contains('sr') && getComputedStyle(e).visibility === 'visible')
            out.add(`${e.tagName}.${e.className} ${e.textContent.trim().slice(0, 30)} ${Math.round(r.left)}..${Math.round(r.right)}`);
        }
      }
      return [...out];
    });
    expect(wide).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(bad).toEqual([]);
  });
}

for (const path of ['/', '/works/', '/works/smilemax/', '/works/ttyl/', '/services/', '/about/', '/questions/', '/contact/', '/404.html']) {
  test(`доступность ${path}`, async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
    await page.goto(path);
    await expect(page.locator('html')).toHaveClass(/ready/, { timeout: 60_000 });
    // долистываем до конца: тексты появляются, когда до них дошли
    const steps = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight / innerHeight));
    for (let i = 0; i <= steps; i++) {
      await page.evaluate((y) => scrollTo({ top: y * innerHeight, behavior: 'instant' }), i);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(1800);
    const r = await new AxeBuilder({ page }).analyze();
    expect(
      r.violations.map(
        (v) =>
          `${v.id}: ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
      ),
    ).toEqual([]);
  });
}
