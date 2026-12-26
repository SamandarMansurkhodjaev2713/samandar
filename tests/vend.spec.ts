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
  await page.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

/** Главная, автомат в кадре и загружен. */
const machine = async (page: Page) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/ready|flat/, { timeout: 60_000 });
  await page.waitForFunction(() => window.world.vendor.ready);
  await page.evaluate(() => {
    const t = window.world.track.stops.find((s) => s.id === 'machine')!;
    scrollTo({ top: t.a + (t.b - t.a) * 0.5, behavior: 'instant' });
  });
  await page.waitForFunction(() => window.world.now.id === 'machine' && window.world.now.t < 0.1);
};
const phase = (page: Page) => page.evaluate(() => window.world.vendor.film.phase);
/** все комнаты снова в доме, в полный рост */
const whole = (page: Page) => page.evaluate(() => [...window.world.house.rooms.values()].every((r) => r.group.parent === window.world.house.group && r.group.scale.x === 1));

test('автомат: строка списка роняет коробку, нажатие открывает её, и страница начинается в комнате', async ({ page }) => {
  await machine(page);
  await page.locator('#machine .codes a[data-code="14"]').click();
  await expect.poll(() => phase(page), { timeout: 15_000 }).toBe('hand');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/works\/klawis\/$/, { timeout: 20_000 });
  await expect(page.locator('h1')).toContainText('Klawis');
  await expect.poll(() => whole(page)).toBe(true);
  await expect.poll(() => phase(page)).toBe('off');
});

test('автомат: Escape возвращает коробку на полку, адрес не меняется', async ({ page }) => {
  await machine(page);
  await page.locator('#machine .codes a[data-code="22"]').click();
  await expect.poll(() => phase(page), { timeout: 15_000 }).toBe('hand');
  await page.keyboard.press('Escape');
  await expect.poll(() => phase(page)).toBe('off');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('#machine h2')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.world.vendor.crate(22)!.visible)).toBe(true);
  expect(await whole(page)).toBe(true);
});

test('автомат: «Сразу к проекту» пропускает фильм', async ({ page }) => {
  await machine(page);
  await page.locator('#machine .codes a[data-code="21"]').click();
  await page.locator('#box button').click();
  await expect(page).toHaveURL(/works\/vamos\/$/, { timeout: 15_000 });
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  expect(await whole(page)).toBe(true);
});

test('автомат: пустая ячейка печатает название гостя и приносит его в форму', async ({ page }) => {
  await machine(page);
  for (const k of ['3', '2']) await page.locator(`#machine .pad [data-key="${k}"]`).click();
  const f = page.locator('#machine .own32');
  await expect(f).toBeVisible();
  await f.locator('input').fill('Пекарня');
  await f.locator('button').click();
  await expect.poll(() => phase(page), { timeout: 15_000 }).toBe('hand');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/contact\/$/, { timeout: 20_000 });
  await expect(page.locator('#f-name')).toHaveValue('Пекарня');
});

test('автомат: «назад» посреди раскрытия не теряет комнату', async ({ page }) => {
  await page.goto('/about/');
  await expect(page.locator('html')).toHaveClass(/ready|flat/, { timeout: 60_000 });
  await page.locator('.nav a[href*="works"]').first().dispatchEvent('click');
  await expect(page).toHaveURL(/works\/$/);
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  await page.waitForFunction(() => window.world.vendor.ready);
  await page.locator('.pad [data-key="4"]').click();
  await page.locator('.pad [data-key="4"]').click();
  await expect.poll(() => phase(page), { timeout: 15_000 }).toBe('hand');
  await page.keyboard.press('Enter');
  await expect.poll(() => phase(page)).toBe('open');
  await page.goBack();
  await expect(page).toHaveURL(/about\/$/);
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  expect(await whole(page)).toBe(true);
});

test('автомат: меньше движения, и работа открывается без фильма', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await machine(page);
  for (const k of ['1', '4']) await page.locator(`#machine .pad [data-key="${k}"]`).click();
  await expect(page).toHaveURL(/works\/klawis\/$/, { timeout: 10_000 });
  expect(await phase(page)).toBe('off');
});
