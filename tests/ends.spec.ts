import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/world/world.ts';

declare global {
  interface Window {
    world: World;
  }
}

const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => m.type() === 'error' && list.push(m.text()));
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

const live = (page: Page) => expect(page.locator('html')).toHaveClass(/ready/, { timeout: 60_000 });
const short = (page: Page) => page.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
const word = (page: Page) => page.evaluate(() => window.world.sign.letters.map((l) => l.ch).join(''));
const stand = (page: Page, id: string, k = 0.5) =>
  page.evaluate(
    ([id, k]) => {
      const t = window.world.track.stops.find((s) => s.id === id)!;
      scrollTo({ top: t.a + (t.b - t.a) * k, behavior: 'instant' });
    },
    [id, k] as const,
  );

test('вступление: счёт честный, буквы упали на места, второй раз короче', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#intro .cap')).toContainText('из 8');
  await live(page);
  await expect(page.locator('#intro')).toHaveCount(0);
  expect(await page.evaluate(() => window.world.sign.letters.every((l) => l.drop === 0) && window.world.power.wash === 1)).toBe(true);
  expect(await page.evaluate(() => sessionStorage.getItem('samandar:intro'))).toBe('1');
});

test('вступление пропускает любая клавиша, сцена остаётся целой', async ({ page }) => {
  await page.goto('/');
  await page.locator('#intro').waitFor();
  await page.keyboard.press('Space');
  await live(page);
  await expect(page.locator('#intro')).toHaveCount(0);
  expect(await page.evaluate(() => window.world.sign.letters.every((l) => l.drop === 0))).toBe(true);
});

test('титры: последняя буква гасит свет, буквы встают обратно', async ({ page }) => {
  await short(page);
  await page.goto('/');
  await live(page);
  await stand(page, 'foot', 0);
  const b = page.locator('.foot [data-act=push]');
  await expect(b).toBeVisible();
  await expect(page.locator('.foot .fr .cta')).toBeInViewport();
  await b.click();
  await expect(b).toHaveText('Поставить обратно');
  await expect.poll(() => page.evaluate(() => window.world.finale!.night), { timeout: 20_000 }).toBe(true);
  await b.click();
  await expect(b).toHaveText('Толкнуть буквы', { timeout: 20_000 });
  expect(await page.evaluate(() => window.world.finale!.night)).toBe(false);
});

test('титры: обычная прокрутка приводит к тому же финалу', async ({ page }) => {
  await short(page);
  await page.goto('/');
  await live(page);
  await stand(page, 'foot', 1);
  await expect.poll(() => page.evaluate(() => window.world.finale!.night), { timeout: 20_000 }).toBe(true);
  await expect(page.locator('.fx .cta')).toBeInViewport();
});

test('набор на крыше: буквы садятся сразу, без кнопки имя возвращается', async ({ page }) => {
  await short(page);
  await page.goto('/');
  await live(page);
  await stand(page, 'yours');
  await page.locator('[data-form=sign] input').pressSequentially('Утро', { delay: 90 });
  await expect.poll(() => word(page)).toBe('УТРО');
  await stand(page, 'foot', 0);
  await expect.poll(() => word(page)).toBe('SAMANDAR');
});
