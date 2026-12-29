import { expect, test } from '@playwright/test';

test('首页可打开，控制台无错误', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await expect(page.getByRole('heading', { name: '最差一届' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('不支持 WebGL2 时给出明确提示', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('不支持 WebGL2');
});
