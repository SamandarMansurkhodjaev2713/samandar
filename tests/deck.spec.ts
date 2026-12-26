import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/world/world.ts';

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

const open = async (page: Page, path: string) => {
  await page.goto(path);
  await expect(page.locator('html')).toHaveClass(/ready/, { timeout: 60_000 });
};
const stand = (page: Page, near = 0) =>
  page.evaluate((near) => {
    const t = window.world.track.stops.find((s) => s.id === 'about' && (s.near ?? 0) === near)!;
    scrollTo({ top: (t.a + t.b) / 2, behavior: 'instant' });
  }, near);
/** Игла в канавке: диск загружен, и запись звучит. */
const playing = (page: Page) => expect.poll(() => page.evaluate(() => window.world.deck.playing && window.world.deck.group.visible), { timeout: 30_000 }).toBe(true);

test('пластинка: нажали строку о человеке, и игла едет на её дорожку', async ({ page }) => {
  await open(page, '/');
  await stand(page);
  await playing(page);
  const b = page.locator('#about [data-track="2"] button');
  await b.click();
  await expect(b).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });
  await expect(page.locator('#about [aria-pressed="true"][type=button]:not(.sound)')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.world.deck.track)).toBe(2);
});

test('пластинка: рука крутит диск назад, и запись едет назад', async ({ page, isMobile }) => {
  test.skip(isMobile, 'пальцем проверяем руками: здесь мышь');
  await open(page, '/');
  await stand(page);
  await playing(page);
  await page.locator('#about [data-track="1"] button').click();
  await expect.poll(() => page.evaluate(() => window.world.deck.pos), { timeout: 10_000 }).toBeGreaterThan(8.6);
  await playing(page);
  // точка на ближнем краю диска: спрашиваем у камеры
  const at = await page.evaluate(() => {
    const w = window.world,
      v = w.camera.position.clone().set(w.deck.group.position.x, 0.0907, 0.11).project(w.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  });
  const y0 = await page.evaluate(() => scrollY);
  await page.mouse.move(at.x - 170, at.y);
  await page.mouse.down();
  const was = await page.evaluate(() => window.world.deck.pos);
  // у ближнего края влево это вперёд, вправо назад
  for (let i = 0; i <= 20; i++) await page.mouse.move(at.x - 170 + i * 17, at.y);
  await page.waitForTimeout(150);
  const now = await page.evaluate(() => window.world.deck.pos);
  await page.mouse.up();
  expect(now).toBeLessThan(was - 0.04);
  expect(await page.evaluate(() => scrollY)).toBe(y0);
});

test('«Обо мне»: дошли до стороны Б, и пластинка перевернулась', async ({ page }) => {
  await open(page, '/about/');
  await playing(page);
  await stand(page, 2);
  await expect.poll(() => page.evaluate(() => window.world.deck.up), { timeout: 15_000 }).toBe(1);
  await expect(page.locator('.side.b .play')).toHaveCount(1, { timeout: 15_000 });
  await stand(page, 0);
  await expect.poll(() => page.evaluate(() => window.world.deck.up), { timeout: 15_000 }).toBe(0);
});

test('404: толкнули пластинку, и игла перескочила на работу', async ({ page }) => {
  await open(page, '/404.html');
  await playing(page);
  expect(await page.evaluate(() => window.world.deck.stuck)).toBe(true);
  await page.locator('[data-leap]').click();
  await expect(page.locator('.jump .hit')).toHaveCount(1, { timeout: 10_000 });
  await expect(page.locator('#live')).toHaveText(/^Игла попала на \S+/);
});
