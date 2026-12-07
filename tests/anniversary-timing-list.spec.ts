import { addAnniversary, anniversaryCard, anniversaryGallery, chooseDate, openAnniversary, openAnniversaryDetails } from './anniversary-actions';
import { expect, test } from '@playwright/test';
import { mergeBackup } from '../src/data/backupModel';
import { nextImportantDate, timing, type Anniversary } from '../src/features/anniversary/model';

const legacy: Anniversary = {
  id: 1, name: '在一起', date: '2025-03-11', yearly: true, theme: '恋爱',
  specialDays: [], icon: '♡', note: '保留旧备注', color: 'lavender', createdAt: 1, updatedAt: 1,
};

test.use({ viewport: { width: 393, height: 864 }, timezoneId: 'Asia/Shanghai' });

test('累计从第一天起算，旧备份与等效显式模式合并时去重', () => {
  expect(timing(legacy, '2025-03-10')).toMatchObject({ kind: 'upcoming', days: 1 });
  expect(timing(legacy, '2025-03-11')).toMatchObject({ kind: 'cumulative', days: 1 });
  expect(timing(legacy, '2026-03-11')).toMatchObject({ kind: 'cumulative', days: 366 });
  const source = { anniversaries: [legacy as Anniversary & { id: number }], categories: [], todos: [], period: null };
  const local = { ...source, anniversaries: [{ ...source.anniversaries[0], timingMode: 'cumulative' as const }] };
  expect(mergeBackup(local, source).records.anniversaries).toEqual(local.anniversaries);
});

test('顶部选择最近一次发生日期，兼顾闰日、同日优先级和历史记录', () => {
  const couple = { ...legacy, date: '2025-06-24' };
  const birthday = { ...legacy, id: 2, name: '小明生日', date: '2000-06-28', theme: '生日' as const };
  const past = { ...legacy, yearly: false };
  const laterCreated = { ...couple, id: 3, name: '同日事件', createdAt: 2 };
  expect(nextImportantDate([laterCreated, birthday, past, couple], '2027-06-14')).toMatchObject({
    title: '在一起两周年', days: 10, occurrence: '2027-06-24',
  });
  expect(nextImportantDate([couple, birthday], '2027-06-24')).toMatchObject({ days: 0, title: '在一起两周年' });
  expect(nextImportantDate([couple, birthday], '2027-06-25')).toMatchObject({ days: 3, title: '小明生日' });
  const leap = { ...birthday, date: '2000-02-29' };
  expect(nextImportantDate([leap], '2027-02-28')).toMatchObject({ days: 0, occurrence: '2027-02-28' });
  expect(nextImportantDate([leap], '2028-02-28')).toMatchObject({ days: 1, occurrence: '2028-02-29' });
  const oneTime = { ...past, date: '2027-06-15' };
  expect(nextImportantDate([couple, oneTime], '2027-06-14')).toMatchObject({ days: 1, occurrence: '2027-06-15' });
  expect(nextImportantDate([past], '2027-06-14')).toBeUndefined();
});

test('旧备份恢复后按计时方式展示，画廊翻页和翻面、编辑和删除', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-19T12:00:00+08:00'));
  await page.goto('/');
  const fixture = [
    legacy,
    { ...legacy, id: 2, name: '生日', date: '2000-06-28', theme: '生日', icon: '🎂', note: '', createdAt: 2 },
    { ...legacy, id: 3, name: '第一次旅行', date: '2025-06-24', theme: '生活', yearly: false, timingMode: 'cumulative', note: '', createdAt: 3 },
  ];
  await page.evaluate(async anniversaries => {
    const models = '/src/data/backupModel.ts';
    const storage = '/src/data/backup.ts';
    const { makeBackup, encodeBackup, decodeBackup } = await import(models);
    const { restoreBackup, exportBackup } = await import(storage);
    const { backup } = await exportBackup();
    const json = encodeBackup(makeBackup({ ...backup.records, anniversaries }, backup.appVersion));
    await restoreBackup(decodeBackup(json), 'replace');
  }, fixture);
  await page.reload();

  await openAnniversary(page);
  const cards = page.getByTestId('anniversary-card');
  const card = (name: string) => anniversaryCard(page, name);
  await expect(cards).toHaveCount(3);
  for (const [name, count] of [['生日', '221'], ['在一起', '619'], ['第一次旅行', '514']]) {
    await expect(card(name).locator('.ann-polaroid-days strong')).toHaveText(count);
  }
  for (const width of [360, 430, 393]) {
    await page.setViewportSize({ width, height: 864 });
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width);
    await expect(anniversaryGallery(page)).toBeInViewport({ ratio: 1 });
  }
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'artifacts/anniversary-393x864.png', animations: 'disabled' });

  await addAnniversary(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: '关闭弹窗' })).toBeVisible();
  await expect(dialog.getByRole('group', { name: '计时方式' })).toBeVisible();
  for (const width of [360, 430, 393]) {
    await page.setViewportSize({ width, height: 864 });
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
  }
  await dialog.getByLabel('纪念日名称').fill('当天事项');
  await dialog.getByLabel('每年重复').uncheck();
  await page.setViewportSize({ width: 360, height: 450 });
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.setViewportSize({ width: 393, height: 864 });
  await expect(card('当天事项').locator('.ann-polaroid-days')).toHaveText('今天');

  let detail = await openAnniversaryDetails(page, '当天事项');
  await detail.getByRole('button', { name: '编辑', exact: true }).click();
  await chooseDate(dialog, '2026-11-18');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card('当天事项').locator('.ann-polaroid-days')).toHaveText('1天前');
  detail = await openAnniversaryDetails(page, '当天事项');
  await detail.getByRole('button', { name: '删除', exact: true }).click();
  await expect(dialog).toContainText('当天事项');
  await dialog.getByRole('button', { name: '删除', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card('当天事项')).toHaveCount(0);
  await expect(cards).toHaveCount(3);

  detail = await openAnniversaryDetails(page, '在一起');
  await expect(detail.locator('.ann-back-dates time')).toHaveAttribute('datetime', '2025-03-11');
  await expect(detail.getByText(legacy.note, { exact: true })).toBeVisible();
  await detail.getByRole('button', { name: '编辑', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '正计时', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByLabel('每年重复')).toBeChecked();
  await dialog.getByRole('button', { name: '倒计时', exact: true }).click();
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.evaluate(async () => {
    const models = '/src/data/backupModel.ts';
    const storage = '/src/data/backup.ts';
    const { decodeBackup } = await import(models);
    const { restoreBackup, exportBackup } = await import(storage);
    const { json } = await exportBackup();
    await restoreBackup(decodeBackup(json), 'replace');
  });
  await page.reload();
  const restored = await page.evaluate(async () => {
    const storage = '/src/data/backup.ts';
    return (await (await import(storage)).exportBackup()).backup.records.anniversaries;
  });
  expect(restored).toHaveLength(3);
  expect(restored.find((row: Anniversary) => row.id === legacy.id)).toMatchObject({
    date: legacy.date, note: legacy.note, color: legacy.color, icon: legacy.icon,
    theme: legacy.theme, yearly: true, timingMode: 'countdown',
  });
  await openAnniversary(page);
  await expect(card('在一起').locator('.ann-polaroid-days')).toHaveText('112天后');
});
