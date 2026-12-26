import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/world/world.ts';
import { hOf, run, tauOf, type Sim } from '../src/world/chain.ts';

declare global {
  interface Window {
    world: World;
  }
}

const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
  await page.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

const open = async (page: Page, path = '/') => {
  await page.goto(path);
  await expect(page.locator('html')).toHaveClass(/ready|flat/, { timeout: 60_000 });
};
const stand = (page: Page, id: string, k: number) =>
  page.evaluate(
    ([id, k]) => {
      const t = window.world.track.stops.find((s) => s.id === id)!;
      scrollTo({ top: t.a + (t.b - t.a) * k, behavior: 'instant' });
    },
    [id, k] as const,
  );

test('цепочка: каждый удар приходит в своё время, петля пройдена с запасом', () => {
  const g = run();
  let r = g.next();
  while (!r.done) r = g.next();
  const { ev } = r.value as Sim,
    want = { clack: 0.514, d0: 1.473, d1: 1.511, d4: 1.766, d8: 2.551, push: 2.803, loop: 3.743, top: 4.196, out: 4.655, hit: 5.23 };
  for (const [k, t] of Object.entries(want)) expect(Math.abs(ev[k]! - t), k).toBeLessThan(0.02);
  // в верхней точке петли скорость больше корня из g·r: шар не падает
  expect(ev.vtop!).toBeGreaterThan(Math.sqrt(9.81 * 0.47));
  for (const h of [0, 0.2, 0.5, 0.8, 1]) expect(hOf(tauOf(h))).toBeCloseTo(h, 5);
});

test('услуги: прокрутка меняет предмет, кнопка с клавиатуры ломает его, и он собирается обратно', async ({ page }) => {
  await open(page);
  await stand(page, 'services', 0.2);
  await expect.poll(() => page.evaluate(() => window.world.dock.item), { timeout: 20_000 }).toBe(1);
  await expect.poll(() => page.evaluate(() => window.world.dock.y), { timeout: 20_000 }).toBeGreaterThan(3);
  await expect(page.locator('.serv li').nth(1)).toHaveClass(/now/);
  await page.locator('.smash').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#live')).toHaveText('Сломано, собираю обратно');
  await expect(page.locator('#live')).toHaveText('Собрано');
  await expect(page.locator('.smash')).toBeFocused();
});

test('услуги: строка под мышью и в фокусе собирает свой предмет', async ({ page, isMobile }) => {
  await open(page);
  await stand(page, 'services', 0);
  await expect.poll(() => page.evaluate(() => window.world.dock.y), { timeout: 20_000 }).toBeGreaterThan(3);
  await page.locator('.serv a').nth(1).focus();
  await expect.poll(() => page.evaluate(() => window.world.dock.item)).toBe(1);
  await expect(page.locator('.serv li').nth(1)).toHaveClass(/now/);
  if (isMobile) return;
  await page.locator('.serv a').nth(4).hover();
  await expect.poll(() => page.evaluate(() => window.world.dock.item)).toBe(4);
});

test('услуги: якорь собирает предмет своей услуги', async ({ page }) => {
  await open(page, '/services/#bot');
  await expect.poll(() => page.evaluate(() => window.world.dock.item), { timeout: 20_000 }).toBe(3);
});

test('метки: толчок ведёт цепочку до света в комнате и не трогает прокрутку', async ({ page }) => {
  await open(page);
  await stand(page, 'steps', 0.02);
  await expect.poll(() => page.evaluate(() => window.world.chain.on), { timeout: 40_000 }).toBe(true);
  const y = await page.evaluate(() => scrollY);
  await page.locator('#steps .push').click();
  await expect.poll(() => page.evaluate(() => window.world.chain.lit), { timeout: 40_000 }).toBe(true);
  await expect(page.locator('#live')).toHaveText('Свет включён, комната готова');
  await expect(page.locator('#steps .push')).toHaveText('Ещё раз');
  await expect(page.locator('#steps .marks li').nth(4)).toHaveClass(/now/);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});

test('меньше движения: предмет ломается и собирается без полёта, толчок сразу показывает конец', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } })).newPage();
  await page.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
  await open(page);
  await stand(page, 'services', 0);
  await expect.poll(() => page.evaluate(() => window.world.dock.y), { timeout: 20_000 }).toBeGreaterThan(3);
  await page.locator('.smash').click();
  await expect(page.locator('#live')).toHaveText('Собрано');
  await stand(page, 'steps', 0.02);
  await expect.poll(() => page.evaluate(() => window.world.chain.on), { timeout: 40_000 }).toBe(true);
  await page.locator('#steps .push').click();
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.world.chain.lit)).toBe(true);
  await page.close();
});

/** Где на экране точка мира. */
const spot = (page: Page, x: number, y: number, z: number) =>
  page.evaluate(
    ([x, y, z]) => {
      const c = window.world.camera,
        mul = (m: number[], v: number[]) => [0, 1, 2, 3].map((r) => m[r]! * v[0]! + m[r + 4]! * v[1]! + m[r + 8]! * v[2]! + m[r + 12]! * v[3]!),
        p = mul(c.projectionMatrix.elements, mul(c.matrixWorldInverse.elements, [x, y, z, 1]));
      return { x: ((p[0]! / p[3]! + 1) / 2) * innerWidth, y: ((1 - p[1]! / p[3]!) / 2) * innerHeight };
    },
    [x, y, z] as const,
  );

test('мышь: предмет крутится и бьётся, красный шар оттягивается и даёт толчок', async ({ page, isMobile }) => {
  test.skip(isMobile, 'на телефоне то же самое делает палец');
  await open(page);
  await stand(page, 'services', 0);
  await expect.poll(() => page.evaluate(() => window.world.dock.y), { timeout: 20_000 }).toBeGreaterThan(3);
  await page.waitForTimeout(2500);
  const a = await spot(page, -14.9, 1.2, -14.8),
    turn = await page.evaluate(() => window.world.dock.kit.turn);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 180, a.y, { steps: 12 });
  expect(Math.abs((await page.evaluate(() => window.world.dock.kit.turn)) - turn)).toBeGreaterThan(0.2);
  await page.mouse.up();
  expect(await page.evaluate(() => window.world.dock.kit.broken)).toBe(false);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.world.dock.kit.broken)).toBe(true);
  await stand(page, 'steps', 0);
  await expect.poll(() => page.evaluate(() => window.world.chain.on), { timeout: 40_000 }).toBe(true);
  await page.waitForTimeout(2500);
  const b = await spot(page, -6.34, 0.42, -18.4);
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.mouse.move(b.x - 90, b.y - 50, { steps: 10 });
  expect(await page.evaluate(() => window.world.chain.running)).toBe(false);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.world.chain.running)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.world.chain.lit), { timeout: 40_000 }).toBe(true);
});
