import { expect, type Page, type Locator } from '@playwright/test';

import { periodEntrance, returnToIsland } from './island-actions';

export const periodCalendar = (page: Page) => page.getByRole('region', { name: '生理期日历' });
export const periodDrawer = (page: Page) => page.getByRole('dialog', { name: '月历与历史花期' });

export async function openPeriodPlant(page: Page) {
  await returnToIsland(page);
  await periodEntrance(page).click();
  await expect(page.getByRole('region', { name: '生理期页面' })).toBeVisible();
}

export async function openPeriodCalendar(page: Page) {
  await page.getByRole('button', { name: '月历与历史花期', exact: true }).click();
  await expect(periodCalendar(page)).toBeVisible();
}

export async function openPeriod(page: Page) {
  await openPeriodPlant(page);
  await openPeriodCalendar(page);
}

export async function expandPeriodDiarySections(scope: Locator | Page) {
  for (const label of ['身体状况', '心情']) {
    const trigger = scope.locator('.period-accordion-trigger').filter({ hasText: label }).first();
    if (await trigger.isVisible() && (await trigger.getAttribute('aria-expanded')) === 'false') {
      await trigger.click();
    }
  }
}

export async function openCalendarDiary(page: Page) {
  const expose = periodDrawer(page).getByRole('button', { name: '记录状态', exact: true });
  if (await expose.isVisible()) await expose.click();
  await expect(periodDrawer(page).getByRole('region', { name: '每日记录' })).toBeVisible();
}

export async function openTodayDiary(page: Page) {
  // Once a diary is saved, this button is named after the day's selected entries.
  await page.getByRole('button', { expanded: false }).and(page.locator('.period-today-trigger')).click();
  await expect(page.getByRole('dialog', { name: '今日记录' })).toBeVisible();
}

export async function openCycleInfo(page: Page) {
  await returnToIsland(page);
  await page.getByRole('button', {name:'打开应用设置', exact:true}).click();
  await page.getByRole('button', {name:'周期信息', exact:true}).click();
  await expect(page.getByRole('heading', {name:'当前周期', exact:true})).toBeVisible();
}

export async function openPeriodEditor(page: Page, date: string) {
  await openCycleInfo(page);
  await page.locator('.period-history-link').click();
  await page.getByRole('button', {name:`修改 ${date}`, exact:true}).click();
}

export async function selectCalendarDate(panel: Locator, date: string) {
  const [year, month] = (await panel.getByRole('heading').innerText()).match(/\d+/g)!.map(Number);
  const distance = (Number(date.slice(0, 4)) - year) * 12 + Number(date.slice(5, 7)) - month;
  for (let i = 0; i < Math.abs(distance); i++) {
    await panel.getByRole('button', {name:distance < 0 ? '上个月' : '下个月', exact:true}).click();
  }
  await panel.getByRole('button', {name:new RegExp(`^${date}`)}).click();
}

export async function recordClosedPeriod(page: Page, start: string, end: string) {
  await selectCalendarDate(periodCalendar(page), start);
  await periodDrawer(page).getByRole('button', {name:'记为经期', exact:true}).click();
  const picker = page.getByRole('dialog', {name:'选择经期结束日期'});
  await selectCalendarDate(picker.locator('.period-calendar'), end);
  await picker.getByRole('button', {name:'保存', exact:true}).click();
  await expect(picker).toHaveCount(0);
  await expect(page.locator('.period-storage')).toHaveCount(0);
}
