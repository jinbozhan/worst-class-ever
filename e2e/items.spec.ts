import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 640, height: 360 } });

test('抽屉里出现道具：对准拿走，关上抽屉后按 Q 使用', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // 不锁定鼠标，各种浏览器都能用拖动瞄准
  await page.addInitScript(() => {
    HTMLElement.prototype.requestPointerLock = () => Promise.reject(new Error('denied'));
  });
  // 这个种子第一次开抽屉就有麻醉针，且老师一时不会来抓
  await page.goto('/?seed=1182&duration=60');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('time')).not.toHaveText('1:00', { timeout: 15_000 });
  await expect(page.getByTestId('action-item')).toBeHidden();
  await page.keyboard.press('KeyR');
  await expect(page.getByText('抽屉里有好东西！对准看看')).toBeVisible();
  await expect(page.getByTestId('action-main')).toContainText('偷喝可乐');
  // 等镜头转完再瞄准；看游戏内时间，机器慢时也可靠
  await expect(page.getByTestId('time')).toHaveText(/0:5[0-7]/);
  await page.screenshot({ path: 'test-results/item-drawer.png' });

  // 道具在可乐的左下方，低头一点就对准；左键同时是“拿走”
  await page.mouse.move(320, 150);
  await page.mouse.down();
  await page.mouse.move(315, 215, { steps: 8 });
  const item = page.getByTestId('action-item');
  await expect(item).toContainText('射麻醉针');
  await page.mouse.up();
  await expect(item).toHaveClass(/empty/);

  await page.keyboard.press('KeyR');
  await expect(item).not.toHaveClass(/empty/);
  await page.screenshot({ path: 'test-results/item-held.png' });
  await page.keyboard.press('KeyQ');
  await expect(item).toBeHidden();
  expect(errors).toEqual([]);
});

test('抽屉里有泡泡糖：按住吹大，边吹边得分，松手收下', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLElement.prototype.requestPointerLock = () => Promise.reject(new Error('denied'));
  });
  // 这个种子第一次开抽屉就有泡泡糖，且老师一时不会撞见
  await page.goto('/?seed=1383&duration=60');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('time')).not.toHaveText('1:00', { timeout: 15_000 });
  await page.keyboard.press('KeyR');
  await expect(page.getByTestId('action-main')).toContainText('偷喝可乐');
  await expect(page.getByTestId('time')).toHaveText(/0:5[0-7]/);
  await page.screenshot({ path: 'test-results/gum-drawer.png' });
  await page.mouse.move(320, 150);
  await page.mouse.down();
  await page.mouse.move(315, 215, { steps: 8 });
  await expect(page.getByTestId('action-main')).toContainText('吹泡泡糖');
  const own = page.getByRole('list', { name: '捣蛋排名' }).locator('.me b');
  await expect
    .poll(async () => Number(await own.textContent()), { timeout: 20_000 })
    .toBeGreaterThan(4);
  await page.screenshot({ path: 'test-results/gum-bubble.png' });
  await page.mouse.up();
  await expect(page.getByTestId('action-main').getByText('吹泡泡糖')).toBeHidden();
});
