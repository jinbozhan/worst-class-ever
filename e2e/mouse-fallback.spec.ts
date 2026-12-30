import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1100, height: 360 } });

test('鼠标无法锁定时，按住拖动可以转身写板书，Esc 可以暂停', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLElement.prototype.requestPointerLock = () => Promise.reject(new Error('denied'));
    const settings = { quality: 'low', sensitivity: 3 };
    localStorage.setItem('worst-class-ever.settings', JSON.stringify(settings));
  });
  await page.goto('/?seed=5&duration=60');
  await page.getByRole('radio', { name: '老师', exact: true }).check();
  await page.getByRole('button', { name: '开始上课' }).click();
  await expect(page.getByTestId('action-chalk')).toBeVisible();
  await page.keyboard.down('KeyF');
  const writing = page.getByRole('meter', { name: /写板书/ });
  let x = 900;
  await page.mouse.move(x, 180);
  await page.mouse.down();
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
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: '暂停' })).toBeVisible();
});
