import { test, expect } from '@playwright/test';
import { addAnniversary, anniversaryGallery, chooseDate, openAnniversary } from './anniversary-actions';
import { anniversaryEntrance, islandHome, periodEntrance, returnToIsland, todoEntrance } from './island-actions';
import { openPeriodPlant, openPeriodCalendar, periodCalendar } from './period-actions';
import { openTodos, selectTodoDate, taskAction } from './task-actions';

test.use({ timezoneId: 'Asia/Shanghai' });
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-19T12:00:00+08:00'));
  await page.route('http://cozy-days.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    try { await route.fulfill({ path: 'dist' + (path === '/' ? '/index.html' : path) }); }
    catch { await route.fulfill({ status: 404 }); }
  });
  await page.goto('http://cozy-days.test/');
});

for (const [width, height] of [[360, 740], [393, 852], [430, 932]]) {
  test(`首页导航 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const entrance of [todoEntrance(page), anniversaryEntrance(page), periodEntrance(page)]) {
      await expect(entrance).toBeInViewport();
      await entrance.focus();
      await expect(entrance).toBeFocused();
    }
    await expect(todoEntrance(page)).toHaveAccessibleName('进入待办手账，今日已完成 0 / 0');
    await page.getByRole('button', { name: '快速记一条待办', exact: true }).click();
    await page.getByRole('textbox', { name: '快速待办内容' }).fill('首页测试');
    await page.getByRole('button', { name: '添加', exact: true }).click();
    await expect(todoEntrance(page)).toHaveAccessibleName('进入待办手账，今日已完成 0 / 1');
    await todoEntrance(page).focus();
    await page.keyboard.press('Enter');
    await expect(islandHome(page)).toHaveCount(0);
    await taskAction(page, '首页测试', 'complete');
    await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
    await returnToIsland(page);
    await expect(todoEntrance(page)).toHaveAccessibleName('进入待办手账，今日已完成 1 / 1');

    await page.getByRole('button', { name: '打开应用设置' }).click();
    for (const group of ['偏好与记录', '数据']) {
      await expect(page.getByRole('region', { name: group, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: /数据备份与恢复/ })).toBeVisible();
    await expect(islandHome(page)).toHaveCount(0);
    await page.getByRole('button', { name: /外观与光影/ }).click();
    await expect(page.getByRole('heading', { name: '外观与光影' })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: '全应用字体' })).toHaveCount(0);
    await page.getByRole('radio', { name: '光影：恒定暖夜' }).check();
    await expect(page.getByRole('radio', { name: '光影：恒定暖夜' })).toBeChecked();
    await page.getByRole('radio', { name: '光影：恒定晨光' }).check();
    await expect(page.locator('html')).toHaveCSS('--app-font-family', /PingFang SC|system-ui/i);
    await expect(page.locator('html')).toHaveCSS('--heading-font-family', /Songti SC|serif/i);
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '周期信息', exact: true }).click();
    await expect(page.getByRole('heading', { name: '周期信息' })).toBeVisible();
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '返回上一页', exact: true }).click();
    await expect(islandHome(page)).toBeVisible();

    await openPeriodPlant(page);
    await openPeriodCalendar(page);
    await expect(periodCalendar(page)).toBeVisible();
    await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();
    await openAnniversary(page);
    await expect(anniversaryGallery(page)).toBeVisible();
    await addAnniversary(page).click();
    await expect(page.getByRole('dialog', { name: '新增纪念日' })).toBeVisible();
    await expect(page.locator('.phone')).toHaveJSProperty('clientWidth', width);
  });
}

test('小岛入口可查看跨日待办和最近纪念日', async ({ page }) => {
  await openTodos(page);
  await expect(page.locator('.todo-empty-card')).toBeVisible();
  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: '新建待办' });
  await dialog.getByRole('textbox', { name: '待办内容' }).fill('昨天的待办');
  await selectTodoDate(page, '2026-11-18');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: /11月18日 周三/ }).locator('.todo-week-dot')).toHaveAttribute('data-state', 'open');
  await returnToIsland(page);
  await openTodos(page);
  await page.getByRole('button', { name: /^全部未完成/ }).click();
  await expect(page.getByRole('button', { name: /^全部未完成/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '编辑：昨天的待办' })).toBeVisible();

  await openAnniversary(page);
  await addAnniversary(page).click();
  dialog = page.getByRole('dialog', { name: '新增纪念日' });
  await dialog.getByLabel('纪念日名称').fill('下一次纪念');
  await chooseDate(dialog, '2026-11-27');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await returnToIsland(page);
  await expect(anniversaryEntrance(page)).toHaveAccessibleName('进入纪念日拱门，下一次纪念 8天');
  await anniversaryEntrance(page).click();
  await expect(anniversaryGallery(page).getByRole('heading', { name: '下一次纪念', level: 2 })).toBeVisible();
});
