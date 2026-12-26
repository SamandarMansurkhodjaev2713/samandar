import { expect, test, type Page } from '@playwright/test';
import type { World } from '../src/world/world.ts';

declare global {
  interface Window {
    world: World;
  }
}

/** Короткое вступление и список ошибок страницы: в конце каждого теста он должен быть пуст. */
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
const stand = (page: Page, id: string, k = 0.5) =>
  page.evaluate(
    ([id, k]) => {
      const t = window.world.track.stops.find((s) => s.id === id)!;
      scrollTo({ top: t.a + (t.b - t.a) * k, behavior: 'instant' });
    },
    [id, k] as const,
  );

test('меню открывается, держит фокус внутри и закрывается по Escape', async ({ page }) => {
  await open(page);
  const b = page.locator('.mb');
  await b.click();
  await expect(b).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('dialog')).toBeVisible();
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement!.closest('#menu, .mb') !== null)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(b).toHaveAttribute('aria-expanded', 'false');
  await expect(b).toBeFocused();
});

test('раздел из меню открывается без перезагрузки, «назад» возвращает на то же место', async ({ page }) => {
  await open(page);
  await page.evaluate(() => ((window as { same?: boolean }).same = true));
  await stand(page, 'photo');
  await page.waitForTimeout(500);
  const y = await page.evaluate(() => scrollY);
  await page.locator('.mb').click();
  await page.locator('#menu ul a[href*="services"]').click();
  await expect(page).toHaveURL(/services\/$/);
  await expect(page.locator('h1')).toContainText('Скажите');
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  await page.goBack();
  await expect(page.locator('#hero h1')).toHaveCount(1);
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(8);
  expect(await page.evaluate(() => (window as { same?: boolean }).same)).toBe(true);
});

test('меню: каждый этаж показывает свою сцену, а нажатие открывает её страницу', async ({ page, isMobile }) => {
  await open(page, '/works/klawis/');
  await page.locator('.mb').click();
  await expect(page.locator('#menu .cab a[data-peek]')).toHaveCount(21);
  // быстрый щелчок: лифт ещё едет, страница его дожидается
  await page.locator('#menu ul a[data-peek="about"]').click();
  await expect(page).toHaveURL(/about\/$/);
  await expect(page.locator('html')).not.toHaveClass(/leaving|menu/);
  await page.waitForFunction(() => window.world.gate.k === 0 && window.world.gate.shown === null);
  await expect(page.locator('h1')).toBeInViewport();
  if (isMobile) return;
  await page.locator('.mb').click();
  await page.locator('#menu .pins a[data-peek="softly"]').hover();
  await page.waitForFunction(() => window.world.gate.shown === 'softly');
  await expect(page).toHaveURL(/about\/$/);
  await expect(page.locator('#menu .floor b')).toHaveText('Softly');
  // набор с клавиатуры: номер работы и Enter
  await page.keyboard.type('14');
  await expect(page.locator('#menu .floor b')).toHaveText('Klawis');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/works\/klawis\/$/);
  await expect(page.locator('html')).not.toHaveClass(/leaving|menu/);
});

test('«назад» посреди перехода: адрес и страница совпадают, значок сайта на месте', async ({ page }) => {
  await open(page);
  const icon = () => page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel~=icon]')!.href);
  const was = await icon();
  await page.locator('.mb').click();
  await page.locator('#menu ul a[href*="services"]').click();
  await expect(page).toHaveURL(/services\/$/);
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  expect(await icon()).toBe(was);
  await page.locator('.mb').click();
  await page.locator('#menu ul a[href*="contact"]').click();
  await page.waitForTimeout(200);
  await page.evaluate(() => history.back());
  await page.waitForTimeout(2500);
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(page.locator('#hero h1')).toHaveCount(1);
});

test('язык меняется на той же странице', async ({ page, isMobile }) => {
  await open(page, '/works/klawis/');
  if (isMobile) await page.locator('.mb').click();
  await page.locator(isMobile ? '#menu .lang' : '.nav .lang').click();
  await expect(page).toHaveURL(/\/en\/works\/klawis\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).not.toHaveClass(/leaving/);
  await expect(page.locator('h1')).toContainText('Klawis');
});

test('автомат: номер роняет коробку и открывает работу', async ({ page }) => {
  await open(page, '/works/');
  await page.waitForFunction(() => window.world.vendor.ready);
  await page.locator('.pad [data-key="1"]').click();
  await page.locator('.pad [data-key="4"]').click();
  await expect(page).toHaveURL(/works\/klawis\/$/, { timeout: 30_000 });
  await expect(page.locator('h1')).toContainText('Klawis');
});

test('автомат: пустая ячейка и чужой номер отвечают словами', async ({ page }) => {
  await open(page, '/works/');
  const help = page.locator('#live');
  for (const k of ['3', '2']) await page.locator(`.pad [data-key="${k}"]`).click();
  await expect(help).not.toBeEmpty();
  const empty = await help.textContent();
  await page.waitForTimeout(1800);
  for (const k of ['9', '9']) await page.locator(`.pad [data-key="${k}"]`).click();
  await expect(help).not.toHaveText(empty!);
  await expect(page).toHaveURL(/works\/$/);
});

test('кран поднимает название гостя, оно остаётся на других страницах и снимается', async ({ page }) => {
  await open(page);
  await stand(page, 'yours');
  const f = page.locator('[data-form=sign]');
  await f.locator('input').fill('Пекарня');
  await f.locator('button').click();
  await expect(f).toHaveAttribute('data-state', 'done', { timeout: 20_000 });
  const word = () => page.evaluate(() => window.world.sign.letters.map((l) => l.ch).join(''));
  expect(await word()).toBe('ПЕКАРНЯ');
  await f.locator('button').click();
  await expect(f).toHaveAttribute('data-state', '', { timeout: 20_000 });
  expect(await word()).toBe('SAMANDAR');
});

test('форма: пустую не пускает, заполненную складывает в сообщение', async ({ page }) => {
  await open(page, '/contact/');
  const send = page.locator('.brief button[type=submit]');
  await send.scrollIntoViewIfNeeded();
  await send.click();
  await expect(page.locator('#e-name')).toBeVisible();
  await expect(page.locator('#f-name')).toBeFocused();
  await page.locator('#f-name').fill('Пекарня «Утро»');
  await page.locator('#f-pain').fill('Заказы теряются');
  await send.click();
  await expect(page.locator('.brief .msg')).toContainText('Заказы теряются');
  await expect(page.locator('.brief .msg')).toContainText('Пекарня «Утро»');
});

test('вопрос проявляет снимок', async ({ page }) => {
  await open(page);
  await stand(page, 'faq');
  const d = page.locator('.qa details').nth(1);
  await d.locator('summary').click();
  await expect(d).toHaveAttribute('open', '');
  await expect(d.locator('p')).toBeVisible();
  // снимок проявляется сам, его можно повесить, а белый свет включить и выключить
  const hang = page.locator('#faq [data-do=hang]'),
    light = page.locator('#faq [data-do=light]');
  await expect(hang).toHaveAttribute('aria-disabled', 'false', { timeout: 30_000 });
  await hang.click();
  await expect.poll(() => page.evaluate(() => window.world.dark.sheet?.ask.text)).toBe('?');
  await light.click();
  await expect(light).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(600);
  await light.click();
  await expect(light).toHaveAttribute('aria-pressed', 'false');
});

test('свой вопрос печатается на листе и никуда не уходит', async ({ page }) => {
  await open(page, '/questions/');
  const f = page.locator('form[data-mine]'),
    url = page.url();
  await f.scrollIntoViewIfNeeded();
  await f.locator('input').fill('А можно в 3D?');
  await f.locator('input').press('Enter');
  await expect(f.locator('.msg')).toHaveText('А можно в 3D?');
  await expect.poll(() => page.evaluate(() => window.world.dark.sheet?.ask.text)).toBe('А можно в 3D?');
  expect(page.url()).toBe(url);
});

test('без WebGL остаётся обычная страница с картинками', async ({ page }) => {
  await open(page, '/?flat');
  await expect(page.locator('html')).toHaveClass(/flat/);
  await expect(page.locator('#hero h1')).toBeVisible();
  await expect(page.locator('#hero .still')).toBeVisible();
  await page.locator('#photo').scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('#photo .still').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(100);
});

test('якорь из ссылки ведёт к нужной услуге', async ({ page }) => {
  await open(page, '/services/#bot');
  const id = await page.locator('.job').nth(3).getAttribute('id');
  await open(page, `/services/#${id}`);
  await expect.poll(() => page.locator(`#${id}`).evaluate((e) => Math.abs(e.getBoundingClientRect().top) < innerHeight * 0.4)).toBe(true);
});
