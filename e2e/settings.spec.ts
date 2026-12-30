import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 640, height: 360 } });

test('设置在刷新后保留，暂停时也能改；声音字幕会显示', async ({ page }) => {
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('checkbox', { name: /声音字幕/ }).check();
  await page.getByRole('checkbox', { name: /低画质/ }).check();
  await page.getByRole('slider', { name: '音量' }).fill('0.3');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /声音字幕/ })).toBeChecked();
  await expect(page.getByRole('slider', { name: '音量' })).toHaveValue('0.3');

  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByText(/提示：按 R 打开抽屉/)).toBeVisible();
  await expect(page.getByText(/脚步声|写字声|薯片声/).first()).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.getByRole('checkbox', { name: '新手提示' }).uncheck();
  await page.getByRole('button', { name: '继续' }).click();
  await expect(page.getByText(/提示：/)).toBeHidden();
});

test('老师转身面向黑板，按住 F 写板书', async ({ page }) => {
  // 半圈约需 480 像素，窗口要够宽
  await page.setViewportSize({ width: 1100, height: 360 });
  await page.addInitScript(() => {
    const settings = { quality: 'low', sensitivity: 3 };
    localStorage.setItem('worst-class-ever.settings', JSON.stringify(settings));
  });
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('radio', { name: '老师', exact: true }).check();
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('action-chalk')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement !== null)).toBe(true);
  await page.keyboard.down('KeyF');
  const writing = page.getByRole('meter', { name: /写板书/ });
  // 从画面中间一直向左转，直到面向黑板
  let x = 550;
  await expect
    .poll(
      async () => {
        x -= 40;
        await page.mouse.move(x, 180);
        return writing.isVisible();
      },
      { intervals: [150], timeout: 15_000 },
    )
    .toBe(true);
});

test('画面上下文丢失时给出提示，而不是卡住', async ({ page }) => {
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('time')).toBeVisible();
  await page.evaluate(() => {
    document.querySelector('canvas')?.dispatchEvent(new Event('webglcontextlost'));
  });
  await expect(page.getByRole('alert')).toContainText('游戏出错了');
});

test('声音设备不可用时，游戏照常进行', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    AudioContext.prototype.resume = () => Promise.reject(new Error('No audio device'));
  });
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('time')).not.toHaveText('1:00');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  // 继续时会重新启动声音
  await page.getByRole('button', { name: '继续' }).click();
  const time = await page.getByTestId('time').textContent();
  await expect(page.getByTestId('time')).not.toHaveText(time ?? '');
  expect(errors).toEqual([]);
});
