import { expect, test, type CDPSession, type Locator } from '@playwright/test';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

async function centerOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('Target is not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const touch = (
  cdp: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  points: { x: number; y: number; id: number }[],
) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });

test('手机上：按住作案、松手停止；趴下后边走边转视角；可暂停', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // 这个种子的老师开局不会撞见偷吃
  await page.goto('/?seed=39&duration=60');
  await expect(page.getByText('点“打开抽屉”')).toBeVisible();
  await page.getByRole('button', { name: '开始上课' }).tap();
  const cdp = await page.context().newCDPSession(page);

  await page.getByRole('button', { name: '打开抽屉' }).tap();
  const act = page.getByRole('button', { name: '偷喝可乐' });
  await expect(act).toBeVisible();
  const at = { ...(await centerOf(act)), id: 1 };
  const progress = page.getByRole('meter', { name: '长按进行中' });
  await touch(cdp, 'touchStart', [at]);
  await expect.poll(() => progress.getAttribute('aria-valuenow')).not.toBe('0');
  await page.screenshot({ path: 'test-results/touch.png' });
  await touch(cdp, 'touchEnd', []);

  await page.getByRole('button', { name: '趴下' }).tap();
  await expect(page.getByRole('button', { name: '站起' })).toBeVisible();

  // 两根手指同时：左手推摇杆，右手拖画面
  const stick = { ...(await centerOf(page.getByTestId('stick'))), id: 1 };
  const look = { x: 430, y: 200, id: 2 };
  await touch(cdp, 'touchStart', [stick]);
  await touch(cdp, 'touchStart', [stick, look]);
  const pushed = { ...stick, y: stick.y - 60 };
  await touch(cdp, 'touchMove', [pushed, { ...look, x: 530 }]);
  await expect(page.getByTestId('stick').locator('i')).toHaveAttribute('style', /-48px/);
  await page.screenshot({ path: 'test-results/touch-look.png' });
  await touch(cdp, 'touchEnd', []);
  await expect(page.getByTestId('stick').locator('i')).toHaveAttribute('style', /\(0px, 0px\)/);

  await page.getByRole('button', { name: '暂停' }).tap();
  await expect(page.getByRole('dialog', { name: '暂停' })).toBeVisible();
  await page.getByRole('button', { name: '继续' }).tap();
  await expect(page.getByTestId('stick')).toBeVisible();
  expect(errors).toEqual([]);
});

test('手机上当老师：扔粉笔；竖屏提示横过来', async ({ page }) => {
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('radio', { name: '老师', exact: true }).check();
  await page.getByRole('button', { name: '开始上课' }).tap();
  await page.getByRole('button', { name: '扔粉笔' }).tap();
  // 冷却只有一瞬，改看提示是否已进入下一条
  await expect(page.getByText(/提示：回讲台/)).toBeVisible();
  await page.screenshot({ path: 'test-results/touch-teacher.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('请把手机横过来玩')).toBeVisible();
});

for (const side of ['学生', '老师'] as const) {
  // 手机屏幕矮，按钮若在屏幕外，玩家不知道还能往下滑；tap 会自动滚动，所以先查可见
  test(`手机上当${side}：玩到结算，并能点到再来一局`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/?seed=39&duration=12');
    if (side === '老师') await page.getByRole('radio', { name: '老师', exact: true }).check();
    await page.getByRole('button', { name: '开始上课' }).tap();
    await page.getByRole('button', { name: side === '老师' ? '扔粉笔' : '打开抽屉' }).tap();

    const result = page.getByRole('dialog', { name: '结算' });
    await expect(result).toBeVisible({ timeout: 40_000 });
    await expect(result).toContainText(side === '老师' ? '你赢了' : '你输了');
    await page.screenshot({ path: `test-results/touch-result-${side}.png` });
    await expect(page.getByRole('button', { name: '回到首页' })).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: '重玩这一局' }).tap();
    await expect(result).toBeHidden();
    await expect(page.getByTestId('stick')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('手机上：拖动对准道具，按大按钮拿走，再点按钮使用', async ({ page }) => {
  // 这个种子第一次开抽屉就有麻醉针
  await page.goto('/?seed=50&duration=60');
  await page.getByRole('button', { name: '开始上课' }).tap();
  await page.getByRole('button', { name: '打开抽屉' }).tap();
  await expect(page.getByRole('button', { name: '偷喝可乐' })).toBeVisible();
  // 等镜头转完再瞄准；看游戏内时间，机器慢时也可靠
  await expect(page.getByTestId('time')).toHaveText(/0:5[0-7]/, { timeout: 20_000 });
  const cdp = await page.context().newCDPSession(page);
  await touch(cdp, 'touchStart', [{ x: 400, y: 200, id: 1 }]);
  await touch(cdp, 'touchMove', [{ x: 398, y: 224, id: 1 }]);
  await touch(cdp, 'touchEnd', []);
  const take = page.getByRole('button', { name: '拿走麻醉针' });
  await expect(take).toBeVisible();
  await touch(cdp, 'touchStart', [{ ...(await centerOf(take)), id: 1 }]);
  const use = page.getByRole('button', { name: '射麻醉针' });
  await expect(use).toBeInViewport({ ratio: 1 });
  await touch(cdp, 'touchEnd', []);
  await page.getByRole('button', { name: '关闭抽屉' }).tap();
  await expect(use).not.toHaveClass(/empty/);
  await page.screenshot({ path: 'test-results/touch-item.png' });
  await use.tap();
  await expect(use).toBeHidden();
});
