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

test('从开局作案到结算，并能重玩同一种子', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=5&duration=15');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('time')).toHaveText(/0:1\d/);

  await page.keyboard.down('KeyE');
  await expect
    .poll(() => page.getByRole('meter', { name: '按住 E 偷吃' }).getAttribute('aria-valuenow'))
    .not.toBe('0');
  await page.keyboard.up('KeyE');
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('meter', { name: '按住 E 玩手机' })).toBeVisible();
  await page.screenshot({ path: 'test-results/crawling.png' });

  const result = page.getByRole('dialog', { name: '结算' });
  await expect(result).toBeVisible({ timeout: 40_000 });
  await expect(result).toContainText('你输了');
  await page.getByRole('button', { name: '重玩这一局' }).click();
  await expect(result).toBeHidden();
  await expect(page.getByTestId('time')).toBeVisible();
  expect(errors).toEqual([]);
});

test('切换队友、扔烟雾弹；暂停时时间停止，继续后恢复', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: '你' })).toContainText('1 号');
  await page.keyboard.press('KeyQ');
  await expect(page.getByRole('listitem').filter({ hasText: '你' })).toContainText('2 号');
  await page.keyboard.press('Digit2');
  await expect(page.getByTestId('smoke')).toHaveText('1');
  await page.screenshot({ path: 'test-results/squad.png' });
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

test('扮演老师：点名；时间到后获胜', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=5&duration=12');
  await page.getByRole('radio', { name: '老师', exact: true }).check();
  await expect(page.getByRole('radio', { name: '班主任' })).toBeHidden();
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('radar')).toBeVisible();

  await page.keyboard.press('KeyQ');
  await expect(page.getByText(/^点名：第 \d 排第 \d 座/)).toBeVisible();
  await expect(page.getByTestId('rollCall')).toHaveClass('empty');
  await page.screenshot({ path: 'test-results/teacher.png' });

  const result = page.getByRole('dialog', { name: '结算' });
  await expect(result).toBeVisible({ timeout: 40_000 });
  await expect(result).toContainText('你赢了');
  expect(errors).toEqual([]);
});
