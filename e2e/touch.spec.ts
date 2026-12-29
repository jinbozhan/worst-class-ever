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
  await page.goto('/?seed=5&duration=60');
  await expect(page.getByText('左边摇杆走动')).toBeVisible();
  await page.getByRole('button', { name: '开始上课' }).tap();
  const cdp = await page.context().newCDPSession(page);

  const act = page.getByRole('button', { name: '偷吃', exact: true });
  const at = { ...(await centerOf(act)), id: 1 };
  const progress = page.getByRole('meter', { name: '偷吃', exact: true });
  await touch(cdp, 'touchStart', [at]);
  await expect.poll(() => progress.getAttribute('aria-valuenow')).not.toBe('0');
  await touch(cdp, 'touchEnd', []);
  await page.screenshot({ path: 'test-results/touch.png' });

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

test('手机上当老师：点名、扔粉笔；竖屏提示横过来', async ({ page }) => {
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('radio', { name: '老师', exact: true }).check();
  await page.getByRole('button', { name: '开始上课' }).tap();
  await page.getByRole('button', { name: '点名' }).tap();
  await expect(page.getByText(/^点名：第 \d 排第 \d 座/)).toBeVisible();
  await page.getByRole('button', { name: '粉笔', exact: true }).tap();
  // 冷却只有一瞬，改看提示是否已进入下一条
  await expect(page.getByText(/提示：回讲台/)).toBeVisible();
  await page.screenshot({ path: 'test-results/touch-teacher.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('请把手机横过来玩')).toBeVisible();
});
