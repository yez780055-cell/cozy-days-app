import { test, expect } from '@playwright/test';
import { chooseDate } from './anniversary-actions';

test.use({ timezoneId: 'Asia/Shanghai' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-19T12:00:00+08:00'));
  await page.route('http://cozy-days.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    try {
      await route.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) });
    } catch {
      await route.fulfill({ status: 404 });
    }
  });
  await page.goto('http://cozy-days.test/');
});

for (const [width, height] of [[360, 740], [393, 852], [430, 932]]) {
  test('首页导航 ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const nav = page.getByRole('navigation', { name: '应用模块' });
    const world = page.locator('.world-stage');

    // 2.0 整屏生态岛首页：无底部 4-Tab 栏，无悬浮文字卡片，生态岛占满视口
    await expect(nav).toHaveCount(0);
    await expect(world).toBeVisible();
    await expect(page.locator('.world-callout')).toHaveCount(0);
    const stageBox = await world.boundingBox();
    expect(stageBox!.width).toBe(width);
    expect(stageBox!.height).toBe(height);

    // 三物件入口可见，支持顶部快速添加待办
    for (const label of ['书桌待办', '记忆拱门', '植物翻牌']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible();
    }
    await page.getByRole('button', { name: '快速记一条待办', exact: true }).click();
    await page.getByRole('textbox', { name: '快速待办内容' }).fill('首页测试');
    await page.getByRole('button', { name: '添加', exact: true }).click();
    await expect(page.getByRole('textbox', { name: '快速待办内容' })).toHaveCount(0);

    // 设置页进出正常
    await page.getByRole('button', { name: '打开应用设置' }).click();
    for (const group of ['偏好与记录', '数据']) {
      await expect(page.getByRole('region', { name: group, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: /数据备份与恢复/ })).toBeVisible();
    await expect(nav).toHaveCount(0);
    await page.getByRole('button', { name: '周期信息', exact: true }).click();
    await expect(page.getByRole('heading', { name: '周期信息' })).toBeVisible();
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '返回上一页', exact: true }).click();
    await expect(world).toBeVisible();
    await expect(nav).toHaveCount(0);

    // 点击生态岛入口进入待办、生理期、纪念日聚焦页（子页保留底部 4-Tab 栏）
    await page.getByRole('button', { name: '书桌待办', exact: true }).click();
    await expect(page.getByRole('button', { name: '编辑：首页测试' })).toBeVisible();
    await expect(nav.getByRole('button')).toHaveCount(4);
    await expect(nav).toHaveCSS('height', '66px');

    await nav.getByRole('button', { name: '生理期', exact: true }).click();
    await expect(page.locator('.period-calendar')).toBeVisible();
    await expect(page.locator('.period-header')).toHaveCount(0);

    await nav.getByRole('button', { name: '纪念日', exact: true }).click();
    await expect(page.getByRole('region', { name: '纪念日收藏' })).toBeVisible();
    await expect(page.locator('.ann-hero')).toHaveCount(0);
    await page.getByRole('button', { name: '新增纪念日', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '新增纪念日' })).toBeVisible();
    await expect(page.locator('.phone')).toHaveJSProperty('clientWidth', width);
  });
}

test('生态岛入口进入待办与纪念日后保留跨日清单与收藏流', async ({ page }) => {
  await page.getByRole('button', { name: '书桌待办', exact: true }).click();
  await expect(page.locator('.todo-empty-card')).toBeVisible();
  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: '想做些什么？' }).fill('昨天的待办');
  await dialog.getByLabel('归属日期', { exact: true }).fill('2026-11-18');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.todo-week button').nth(2).locator('.todo-week-dot')).toHaveAttribute('data-state', 'open');

  await page.getByRole('button', { name: /回到生态岛/ }).click();
  await expect(page.locator('.world-stage')).toBeVisible();
  await page.getByRole('button', { name: '记忆拱门', exact: true }).click();
  await page.getByRole('button', { name: '新增纪念日', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('纪念日名称').fill('下一次纪念');
  await chooseDate(dialog, '2026-11-27');
  await dialog.getByRole('button', { name: '保存纪念日' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('region', { name: '纪念日收藏' })).toBeVisible();
});
