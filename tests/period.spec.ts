import { test, expect } from '@playwright/test';
import {
  expandPeriodDiarySections, openCalendarDiary, openCycleInfo, openPeriod, openPeriodCalendar,
  openPeriodEditor, openPeriodPlant, openTodayDiary, periodCalendar,
  periodDrawer, recordClosedPeriod, selectCalendarDate,
} from './period-actions';
import { openTodos } from './task-actions';
import {
  addDays, cycleStats, dateStatus, dayNumber, daysBetween, emptyData,
  monthGrid, shiftMonth, validatePeriod,
} from '../src/features/period/model';

test.use({ timezoneId: 'Asia/Shanghai' });

test('date-only arithmetic, cycle stats, overlap validation and 6-cycle observation cap', () => {
  expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  expect(Number.isNaN(dayNumber('2026-02-29'))).toBeTruthy();
  for (const month of ['2024-02', '2026-02', '2026-08', '2026-11']) {
    const grid = monthGrid(month);
    expect(grid.length % 7).toBe(0);
    expect(new Date(dayNumber(grid[0]) * 86400000).getUTCDay()).toBe(0);
    expect(new Set(grid).size).toBe(grid.length);
  }
  expect(monthGrid('2026-08')).toHaveLength(42);
  expect(monthGrid('2024-02')).toContain('2024-02-29');

  const data = emptyData();
  expect(cycleStats(data, '2026-10-23').cycleDay).toBeUndefined();
  data.periods = [
    { id: 'a', start: '2026-08-25', end: '2026-08-28' },
    { id: 'b', start: '2026-09-22', end: '2026-09-26' },
    { id: 'c', start: '2026-10-21' },
  ];
  expect(cycleStats(data, '2026-10-23')).toMatchObject({
    cycleDay: 3, cycleLength: 29, periodLength: 5, next: '2026-11-19', remaining: 27, cycleSamples: 2, periodSamples: 2,
  });
  expect(dateStatus('2026-10-23', data, '2026-10-23')).toBe('actual');
  expect(dateStatus('2026-11-19', data, '2026-10-23')).toBe('predicted');
  expect(dateStatus('2026-11-05', data, '2026-10-23')).toBe('ovulation');
  expect(dateStatus('2026-11-01', data, '2026-10-23')).toBe('fertile');
  expect(cycleStats(data, '2027-01-01').remaining).toBeLessThan(0);
  expect(dateStatus('2027-01-05', data, '2027-01-01')).toBe('');
  data.periods[2].end = '2026-10-25';
  expect(dateStatus('2027-01-05', data, '2027-01-01')).toBe('');

  const rows = [{ id: 'a', start: '2026-10-01', end: '2026-10-05' }];
  expect(validatePeriod({ id: 'b', start: '2026-10-05' }, rows, '2026-10-23')).toContain('重叠');
  expect(validatePeriod({ id: 'b', start: '2026-10-24' }, rows, '2026-10-23')).toContain('未来');
  expect(validatePeriod({ id: 'b', start: '2026-02-30' }, rows, '2026-10-23')).toContain('有效');
  expect(validatePeriod({ id: 'b', start: '2026-10-06', end: '2026-10-04' }, rows, '2026-10-23')).toContain('早于');
  expect(validatePeriod({ id: 'b', start: '2026-10-06' }, rows, '2026-10-23')).toBeUndefined();
  expect(validatePeriod(rows[0], rows, '2026-10-23')).toBeUndefined();

  const sixPlus = emptyData();
  sixPlus.periods = Array.from({ length: 8 }, (_, i) => ({
    id: String(i),
    start: addDays('2026-01-01', i === 0 ? 0 : 10 + i * 28),
    end: addDays('2026-01-01', (i === 0 ? 0 : 10 + i * 28) + 3),
  }));
  expect(cycleStats(sixPlus, '2026-10-23')).toMatchObject({
    cycleLength: 28, periodLength: 4, cycleSamples: 6, periodSamples: 6,
  });
});

test.describe('period UI flows (2.5D v9)', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-10-23T04:00:00Z'));
    await page.goto('/');
  });

  test('diaries persist independently and history takes priority over fallback settings', async ({ page }) => {
    await openPeriodPlant(page);
    await expect(page.getByText('暂无周期记录', { exact: true })).toBeVisible();
    await expect(page.locator('.period-flip-card--0')).toHaveText('10月');
    await openPeriodCalendar(page);
    await recordClosedPeriod(page, '2026-09-25', '2026-09-29');
    await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();
    await page.getByRole('button', { name: '经期来了', exact: true }).click();
    await expect(page.locator('.period-flip-card--0')).toHaveText('第');
    await expect(page.locator('.period-flip-card--1')).toHaveText('1');
    await expect(page.locator('.period-flip-card--2')).toHaveText('天');
    await openTodayDiary(page);
    const todaySheet = page.getByRole('dialog', { name: '今日记录' });
    await expect(todaySheet.getByRole('button', { name: '较多', exact: true })).toBeVisible();
    await expect(todaySheet.locator('.period-accordion-trigger').first()).toHaveAttribute('aria-expanded', 'false');
    await expandPeriodDiarySections(todaySheet);
    for (const choice of ['较多', '腹痛', '疲惫', '开心']) {
      await todaySheet.getByRole('button', { name: choice, exact: true }).click();
    }
    await expect(page.locator('.period-storage')).toHaveCount(0);
    await page.getByRole('button', { name: '关闭今日记录', exact: true }).click();
    await openCycleInfo(page);
    await page.getByRole('button', { name: '周期设置', exact: true }).click();
    await page.getByLabel('默认周期长度（天）').fill('30');
    await page.getByRole('button', { name: '保存周期设置' }).click();
    await expect(page.getByRole('button', { name: /平均周期长度：28 天/ })).toBeVisible();
    await page.reload();
    await openPeriodPlant(page);
    await openTodayDiary(page);
    await expandPeriodDiarySections(todaySheet);
    for (const choice of ['较多', '腹痛', '疲惫', '开心']) {
      await expect(todaySheet.getByRole('button', { name: choice, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    await page.getByRole('button', { name: '关闭今日记录', exact: true }).click();
    await openPeriodCalendar(page);
    await selectCalendarDate(periodCalendar(page), '2026-10-22');
    await openCalendarDiary(page);
    const drawerDaily = periodDrawer(page).getByRole('region', { name: '每日记录' });
    await expandPeriodDiarySections(drawerDaily);
    await expect(drawerDaily.getByRole('button', { name: '较多', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await drawerDaily.getByRole('button', { name: '平静', exact: true }).click();
    await periodCalendar(page).getByRole('button', { name: '今天', exact: true }).click();
    await openCalendarDiary(page);
    await expandPeriodDiarySections(drawerDaily);
    await expect(drawerDaily.getByRole('button', { name: '开心', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('history edit checks overlap, deletion preserves diary, and history delete failure retries cleanly', async ({ page }) => {
    await openPeriod(page);
    await recordClosedPeriod(page, '2026-10-01', '2026-10-05');
    await recordClosedPeriod(page, '2026-10-10', '2026-10-12');
    await selectCalendarDate(periodCalendar(page), '2026-10-02');
    await openCalendarDiary(page);
    await expect(page.getByRole('button', { name: '修改这次经期', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '记为经期', exact: true })).toHaveCount(0);
    await expandPeriodDiarySections(periodDrawer(page));
    await page.getByRole('button', { name: '平静', exact: true }).click();
    await expect(page.locator('.period-storage')).toHaveCount(0);
    await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();

    await openPeriodEditor(page, '2026-10-01');
    await page.getByLabel(/结束日期/).fill('2026-10-10');
    await page.getByRole('button', { name: '保存经期记录' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('重叠');
    await page.getByLabel(/结束日期/).fill('2026-10-04');
    await page.getByRole('button', { name: '保存经期记录' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: '周期设置', exact: true }).click();
    await page.getByLabel('默认周期长度（天）').fill('32');
    await page.getByRole('button', { name: '保存周期设置' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.locator('.period-history-link').click();
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
        if (this.transaction.db.name === 'cozy-days-period') throw new DOMException('Synthetic quota', 'QuotaExceededError');
        return put.apply(this, args);
      };
      (window as unknown as { restoreWrites: () => void }).restoreWrites = () => { IDBObjectStore.prototype.put = put; };
    });
    await page.getByRole('button', { name: '删除 2026-10-01', exact: true }).click();
    await page.getByRole('button', { name: '确认删除', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('alert')).toContainText('尚未保存');
    await page.evaluate(() => (window as unknown as { restoreWrites: () => void }).restoreWrites());
    await dialog.getByRole('button', { name: '重试保存', exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: '修改 2026-10-01' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /设定周期长度：32 天/ })).toBeVisible();

    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '返回上一页', exact: true }).click();
    await openPeriod(page);
    await selectCalendarDate(periodCalendar(page), '2026-10-02');
    await openCalendarDiary(page);
    await expandPeriodDiarySections(periodDrawer(page));
    await expect(page.getByRole('button', { name: '平静', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('same-day undo, cross-day closure, six-week calendar, tap targets, state colors, and offline plant resilience', async ({ page, context }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.route('**/assets/world-25d/period-plant.webp', route => route.abort());
    await Promise.all([page.waitForEvent('requestfailed', req => req.url().endsWith('/period-plant.webp')), openPeriodPlant(page)]);

    await page.getByRole('button', { name: '经期来了', exact: true }).click();
    await openPeriodCalendar(page);
    await expect(periodCalendar(page).getByRole('button', { name: /^2026-10-23/ })).toHaveClass(/actual/);
    await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();
    await page.reload();
    await openPeriodPlant(page);
    await page.getByRole('button', { name: '经期结束了', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '经期来了', exact: true })).toBeVisible();
    await openCycleInfo(page);
    await expect(page.getByText('暂无周期预测')).toBeVisible();
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '返回上一页', exact: true }).click();

    await openPeriod(page);
    await recordClosedPeriod(page, '2026-10-16', '2026-10-19');
    await expect(periodCalendar(page).getByRole('button', { name: '2026-10-30 预测排卵日' })).toBeVisible();
    await expect(periodCalendar(page).locator('.period-date.actual')).toHaveCount(4);
    await expect(periodCalendar(page).locator('.period-date.fertile')).not.toHaveCount(0);
    await expect(periodCalendar(page).locator('.period-date.ovulation')).toHaveCount(1);
    const controls = periodDrawer(page).locator('.period-calendar header button, .period-drawer-icon-btn');
    expect(await controls.evaluateAll(buttons => buttons.every(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height) >= 34))).toBe(true);
    expect(await periodDrawer(page).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    await selectCalendarDate(periodCalendar(page), '2026-09-30');
    await periodDrawer(page).getByRole('button', { name: '记为经期', exact: true }).click();
    const picker = page.getByRole('dialog', { name: '选择经期结束日期' });
    await expect(picker.getByRole('button', { name: '保存', exact: true })).toBeDisabled();
    await expect(picker.getByRole('button', { name: /^2026-09-29/ })).toBeDisabled();
    await picker.getByRole('button', { name: '下个月', exact: true }).click();
    await expect(picker.getByRole('button', { name: /^2026-10-24/ })).toBeDisabled();
    await picker.getByRole('button', { name: /^2026-10-17/ }).click();
    await picker.getByRole('button', { name: '保存', exact: true }).click();
    await expect(picker.getByRole('alert')).toContainText('重叠');
    await picker.getByRole('button', { name: '关闭弹窗', exact: true }).click();
    await expect(picker).toHaveCount(0);
    await periodCalendar(page).getByRole('button', { name: '今天', exact: true }).click();

    // 6-week grid check (2026-08) & future diary lock + cross-month end picker bounds
    await periodCalendar(page).getByRole('button', { name: '上个月', exact: true }).click();
    await periodCalendar(page).getByRole('button', { name: '上个月', exact: true }).click();
    await expect(periodCalendar(page).getByRole('heading')).toHaveText('2026 年 8 月');
    await expect(periodCalendar(page).locator('.period-date')).toHaveCount(42);
    await periodCalendar(page).getByRole('button', { name: '今天', exact: true }).click();

    await periodCalendar(page).getByRole('button', { name: '下个月', exact: true }).click();
    await periodCalendar(page).getByRole('button', { name: /^2026-11-15/ }).click();
    await openCalendarDiary(page);
    await expect(page.getByRole('button', { name: '较多', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();

    await context.setOffline(true);
    await openTodayDiary(page);
    const todaySheet = page.getByRole('dialog', { name: '今日记录' });
    await expandPeriodDiarySections(todaySheet);
    const mood = todaySheet.getByRole('button', { name: '平静', exact: true });
    await mood.click();
    await expect(mood).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.period-storage')).toHaveCount(0);

    await context.setOffline(false);
    await page.getByRole('button', { name: '关闭今日记录', exact: true }).click();
    await page.getByRole('button', { name: '经期来了', exact: true }).click();
    await expect(page.locator('.period-storage')).toHaveCount(0);
    await page.clock.setFixedTime(new Date('2026-10-26T04:00:00Z'));
    await page.reload();
    await openPeriodPlant(page);
    await openPeriodCalendar(page);
    await selectCalendarDate(periodCalendar(page), '2026-10-23');
    await periodDrawer(page).getByRole('button', { name: '取消经期', exact: true }).click();
    const confirmCancel = page.getByRole('dialog', { name: '取消这次经期记录？' });
    await expect(confirmCancel).toBeVisible();
    await confirmCancel.getByRole('button', { name: '取消', exact: true }).click();
    await expect(confirmCancel).toHaveCount(0);
    await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();
    await page.getByRole('button', { name: '经期结束了', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.period-storage')).toHaveCount(0);
    await openPeriodCalendar(page);
    await expect(periodCalendar(page).getByRole('button', { name: /^2026-10-26/ })).toHaveClass(/actual/);
    await expect(periodCalendar(page).getByRole('button', { name: /^2026-10-27/ })).not.toHaveClass(/actual/);
    await page.reload();
    await openPeriod(page);
    await expect(periodCalendar(page).getByRole('button', { name: /^2026-10-26/ })).toHaveClass(/actual/);
    await expect(periodCalendar(page).getByRole('button', { name: /^2026-10-27/ })).not.toHaveClass(/actual/);
  });

  test('todo isolation and offline retry persist the latest diary', async ({ page, context }) => {
    await openTodos(page);
    await page.getByRole('button', { name: '新增待办', exact: true }).click();
    await page.getByRole('textbox', { name: '待办内容' }).fill('保留待办');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await openPeriodPlant(page);
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
        if (this.transaction.db.name === 'cozy-days-period') {
          IDBObjectStore.prototype.put = original;
          throw new DOMException('Synthetic failure', 'QuotaExceededError');
        }
        return original.apply(this, args);
      };
    });
    await openTodayDiary(page);
    const todaySheet = page.getByRole('dialog', { name: '今日记录' });
    await expandPeriodDiarySections(todaySheet);
    await todaySheet.getByRole('button', { name: '开心', exact: true }).click();
    await page.getByRole('button', { name: '关闭今日记录', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('保存失败');
    await page.getByRole('button', { name: '重试', exact: true }).click();
    await expect(page.locator('.period-storage')).toHaveCount(0);

    await context.setOffline(true);
    await openTodayDiary(page);
    await expandPeriodDiarySections(todaySheet);
    await todaySheet.getByRole('button', { name: '腹痛', exact: true }).click();
    await expect(page.locator('.period-storage')).toHaveCount(0);
    await context.setOffline(false);
    await page.reload();
    await openPeriodPlant(page);
    await openTodayDiary(page);
    await expandPeriodDiarySections(todaySheet);
    for (const choice of ['开心', '腹痛']) {
      await expect(todaySheet.getByRole('button', { name: choice, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    await page.getByRole('button', { name: '关闭今日记录', exact: true }).click();
    await openTodos(page);
    await expect(page.getByRole('button', { name: '编辑：保留待办', exact: true })).toBeVisible();
  });
});
