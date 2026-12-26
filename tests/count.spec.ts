import { expect, test } from '@playwright/test';

/** Счётчики собираются без номеров, поэтому здесь проверяем главное обещание: без разрешения и без номера наружу не уходит ничего. */
test('сайт не ходит к чужим счётчикам, пока их не подключили', async ({ page, baseURL }) => {
  const away: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) away.push(r.url());
  });
  await page.addInitScript(() => sessionStorage.setItem('samandar:intro', '1'));
  await page.goto('/privacy/');
  await expect(page.locator('html')).toHaveClass(/ready/, { timeout: 60_000 });
  await expect(page.locator('h1')).toContainText('Что сайт о вас знает');
  await expect(page.locator('[data-count-row]')).toBeHidden();
  await expect(page.locator('.count')).toHaveCount(0);
  expect(away).toEqual([]);
});

test('у каждой страницы один граф для поиска, и в нём есть автор', async ({ request }) => {
  for (const path of ['/', '/en/', '/works/klawis/', '/services/', '/about/', '/questions/']) {
    const html = await (await request.get(path)).text(),
      all = [...html.matchAll(/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(all).toHaveLength(1);
    const graph = (JSON.parse(all[0]![1]!) as { '@graph': { '@type': string; '@id'?: string }[] })['@graph'],
      ids = graph.map((x) => x['@id']).filter(Boolean);
    expect(graph.map((x) => x['@type'])).toContain('Person');
    expect(new Set(ids).size).toBe(ids.length);
  }
});
