import { expect, test, type Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

// 软件渲染较慢，用小画面
test.use({ viewport: { width: 640, height: 360 } });

test('开抽屉、对准零食、长按偷吃，直到结算，并能重玩同一种子', async ({ page }) => {
  const errors = collectErrors(page);
  // 这个种子的老师开局不会撞见偷吃
  await page.goto('/?seed=39&duration=25');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('time')).toHaveText(/0:2\d/);
  await expect(page.getByTestId('action-main')).toHaveClass(/empty/);

  await page.keyboard.press('KeyR');
  await expect(page.getByTestId('action-drawer')).toContainText('关闭抽屉');
  // 镜头自动转向抽屉，停在可乐上
  await expect(page.getByTestId('action-main')).toContainText('偷喝可乐');
  await page.screenshot({ path: 'test-results/drawer.png' });
  await page.keyboard.down('KeyE');
  const progress = page.getByRole('meter', { name: '长按进行中' });
  await expect.poll(() => progress.getAttribute('aria-valuenow')).not.toBe('0');
  await page.screenshot({ path: 'test-results/eating.png' });
  await page.keyboard.up('KeyE');
  await page.keyboard.press('KeyR');
  await page.keyboard.press('KeyB');
  await expect(page.getByTestId('action-book')).toContainText('放下书');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-results/book.png' });
  await page.keyboard.press('KeyC');
  await expect(page.getByTestId('action-main')).toContainText('玩手机');

  const result = page.getByRole('dialog', { name: '结算' });
  await expect(result).toBeVisible({ timeout: 40_000 });
  await expect(result).toContainText('你输了');
  await page.getByRole('button', { name: '重玩这一局' }).click();
  await expect(result).toBeHidden();
  await expect(page.getByTestId('time')).toBeVisible();
  expect(errors).toEqual([]);
});

test('暂停时时间停止，继续后恢复；离座后按钮随之变化', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByRole('list', { name: '捣蛋排名' }).getByRole('listitem')).toHaveCount(5);
  await page.keyboard.press('KeyF');
  await expect(page.getByTestId('action-sit')).toContainText('坐下');
  await expect(page.getByTestId('action-drawer')).toBeHidden();
  await page.screenshot({ path: 'test-results/standing.png' });
  await expect(page.getByTestId('time')).not.toHaveText('1:00');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('dialog', { name: '暂停' })).toBeVisible();
  const frozen = await page.getByTestId('time').textContent();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('time')).toHaveText(frozen ?? '');
  await page.getByRole('button', { name: '继续' }).click();
  await expect(page.getByTestId('time')).not.toHaveText(frozen ?? '');
  expect(errors).toEqual([]);
});

test('扮演老师：时间到后获胜；看不到排名', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=5&duration=12');
  await page.getByRole('radio', { name: '老师', exact: true }).check();
  await expect(page.getByRole('radio', { name: '班主任' })).toBeHidden();
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('action-chalk')).toBeVisible();
  await expect(page.getByRole('list', { name: '捣蛋排名' })).toBeHidden();
  await page.screenshot({ path: 'test-results/teacher.png' });

  const result = page.getByRole('dialog', { name: '结算' });
  await expect(result).toBeVisible({ timeout: 40_000 });
  await expect(result).toContainText('你赢了');
  expect(errors).toEqual([]);
});
