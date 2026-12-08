import { test, expect, type Page } from '@playwright/test';
import {
  addAnniversary, anniversaryCard, anniversaryGallery, chooseDate,
  openAnniversary, openAnniversaryDetails,
} from './anniversary-actions';
import { openTodos } from './task-actions';
import { mergeBackup } from '../src/data/backupModel';
import { inYear, nextImportantDate, timing, validDate, type Anniversary } from '../src/features/anniversary/model';

const event = (date: string, yearly = false): Anniversary => ({
  name: '测试', date, yearly, color: 'pink', theme: '生活', note: '', icon: '', createdAt: 0, updatedAt: 0,
});

const legacy: Anniversary = {
  id: 1, name: '在一起', date: '2025-03-11', yearly: true, theme: '恋爱',
  specialDays: [], icon: '♡', note: '保留旧备注', color: 'lavender', createdAt: 1, updatedAt: 1,
};

async function open(page: Page) {
  await page.goto('/');
  await openAnniversary(page);
  await expect(addAnniversary(page)).toBeEnabled();
}

async function add(page: Page, name: string, date: string, yearly = true) {
  await addAnniversary(page).click();
  const form = page.getByRole('dialog', { name: '新增纪念日', exact: true });
  await form.getByLabel('纪念日名称').fill(name);
  await chooseDate(form, date);
  await form.getByLabel('每年重复').setChecked(yearly);
  await form.getByLabel('备注', { exact: true }).fill('把这一天，好好收藏 ♡');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await expect(form).not.toBeVisible();
}

test('单次/年度/闰日/有效日期与累计周年及首页最近节点计算', () => {
  expect(timing(event('2026-10-23'), '2026-10-23').days).toBe(0);
  expect(timing(event('2026-10-22'), '2026-10-23').days).toBe(-1);
  expect(timing(event('2027-01-01'), '2026-12-31').days).toBe(1);
  expect(timing(event('2024-03-01'), '2024-02-28').days).toBe(2);
  expect(timing(event('2025-03-01'), '2025-02-28').days).toBe(1);

  expect(timing(event('2020-05-20', true), '2026-10-23')).toMatchObject({ occurrence: '2027-05-20', years: 6 });
  expect(timing(event('2020-10-23', true), '2026-10-23')).toMatchObject({ days: 0, years: 6 });
  expect(timing(event('2030-01-01', true), '2026-10-23')).toMatchObject({ occurrence: '2030-01-01', years: 0 });
  expect(inYear(event('2030-01-01', true), 2029)).toBeNull();
  expect(inYear(event('2020-05-20'), 2026)).toBeNull();

  const leap = event('2000-02-29', true);
  expect(timing(leap, '2025-02-28')).toMatchObject({ days: 0, occurrence: '2025-02-28', years: 25 });
  expect(timing(leap, '2027-03-01').occurrence).toBe('2028-02-29');
  expect(inYear(leap, 2100)).toBe('2100-02-28');
  expect(inYear(leap, 2400)).toBe('2400-02-29');

  for (const key of ['2025-02-29', '2026-13-01', '2026-04-31', '2026-1-1', '', '0001-01-01']) {
    expect(validDate(key)).toBe(false);
  }
  expect(validDate('2024-02-29')).toBe(true);

  expect(timing(legacy, '2025-03-10')).toMatchObject({ kind: 'upcoming', days: 1 });
  expect(timing(legacy, '2025-03-11')).toMatchObject({ kind: 'cumulative', days: 1 });
  expect(timing(legacy, '2026-03-11')).toMatchObject({ kind: 'cumulative', days: 366 });
  const source = { anniversaries: [legacy as Anniversary & { id: number }], categories: [], todos: [], period: null };
  const local = { ...source, anniversaries: [{ ...source.anniversaries[0], timingMode: 'cumulative' as const }] };
  expect(mergeBackup(local, source).records.anniversaries).toEqual(local.anniversaries);

  const couple = { ...legacy, date: '2025-06-24' };
  const birthday = { ...legacy, id: 2, name: '小明生日', date: '2000-06-28', theme: '生日' as const };
  const past = { ...legacy, yearly: false };
  const laterCreated = { ...couple, id: 3, name: '同日事件', createdAt: 2 };
  expect(nextImportantDate([laterCreated, birthday, past, couple], '2027-06-14')).toMatchObject({
    title: '在一起两周年', days: 10, occurrence: '2027-06-24',
  });
  expect(nextImportantDate([couple, birthday], '2027-06-24')).toMatchObject({ days: 0, title: '在一起两周年' });
  expect(nextImportantDate([couple, birthday], '2027-06-25')).toMatchObject({ days: 3, title: '小明生日' });
  const leapBirthday = { ...birthday, date: '2000-02-29' };
  expect(nextImportantDate([leapBirthday], '2027-02-28')).toMatchObject({ days: 0, occurrence: '2027-02-28' });
  expect(nextImportantDate([leapBirthday], '2028-02-28')).toMatchObject({ days: 1, occurrence: '2028-02-29' });
  const oneTime = { ...past, date: '2027-06-15' };
  expect(nextImportantDate([couple, oneTime], '2027-06-14')).toMatchObject({ days: 1, occurrence: '2027-06-15' });
  expect(nextImportantDate([past], '2027-06-14')).toBeUndefined();
});

for (const zone of ['America/Los_Angeles', 'Pacific/Kiritimati']) {
  test(`本地日期、UTC跨日与夏令时：${zone}`, async ({ browser }) => {
    const context = await browser.newContext({ timezoneId: zone });
    const page = await context.newPage();
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const modulePath = '/src/features/anniversary/model.ts';
      const { dateKey, timing } = await import(modulePath);
      const sample = { date: '2026-03-09', yearly: false };
      return { key: dateKey(new Date('2026-01-01T00:30:00+14:00')), days: timing(sample, '2026-03-07').days };
    });
    expect(result.key).toBe(zone === 'America/Los_Angeles' ? '2025-12-31' : '2026-01-01');
    expect(result.days).toBe(2);
    await context.close();
  });
}

test('从v3升级保留待办与分类数据，且插画缺失与离线新增仍保留', async ({ page, context }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.clock.setFixedTime(new Date('2026-10-23T12:00:00+08:00'));
  await page.route('**/migration-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Migration fixture</title>' }));
  await page.goto('/migration-fixture');
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('little-days', 30);
      request.onupgradeneeded = () => {
        const db = request.result;
        const todos = db.createObjectStore('todos', { keyPath: 'id', autoIncrement: true });
        for (const name of ['date', 'completed', 'createdAt', 'categoryId']) todos.createIndex(name, name);
        const categories = db.createObjectStore('categories', { keyPath: 'id' });
        categories.createIndex('key', 'key', { unique: true });
        categories.createIndex('createdAt', 'createdAt');
        categories.put({ id: 'life', name: '生活', key: '生活', builtin: false, createdAt: 1 });
        todos.put({ id: 42, text: '保留原有待办', date: '2026-10-23', completed: false, categoryId: 'life', createdAt: 1 });
      };
      request.onsuccess = () => { request.result.close(); resolve(); };
      request.onerror = () => reject(request.error);
    });
  });
  await page.route('**/assets/world-25d/anniversary-arch.webp', route => route.abort());
  await Promise.all([page.waitForEvent('requestfailed', req => req.url().endsWith('/anniversary-arch.webp')), open(page)]);
  await expect(addAnniversary(page)).toBeVisible();
  await context.setOffline(true);
  await add(page, '离线也能收藏', '2026-10-23');
  await expect(page.getByTestId('anniversary-card')).toContainText('离线也能收藏');
  await openTodos(page);
  await expect(page.getByRole('button', { name: '编辑：保留原有待办', exact: true })).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await openAnniversary(page);
  await expect(page.getByTestId('anniversary-card')).toContainText('离线也能收藏');
});

test('360×480 可取消草稿并保存所有可编辑字段，区分起始日与发生日', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 480 });
  await page.clock.setFixedTime(new Date('2026-10-23T12:00:00+08:00'));
  await open(page);
  await add(page, '小屏编辑', '2026-10-23');
  await openAnniversaryDetails(page, '小屏编辑');
  const edit = page.getByRole('button', { name: '编辑', exact: true });
  await edit.click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('纪念日名称').fill('取消后的草稿');
  await editor.getByRole('button', { name: '关闭弹窗', exact: true }).click();
  await editor.getByRole('button', { name: '放弃修改' }).click();
  await expect(editor).toHaveCount(0);
  await expect(edit).toBeFocused();
  await edit.click();
  await expect(editor.getByLabel('纪念日名称')).toHaveValue('小屏编辑');
  await editor.getByLabel('纪念日名称').fill('小屏完整编辑');
  await chooseDate(editor, '2024-02-29');
  await editor.getByRole('button', { name: '正计时', exact: true }).click();
  await editor.getByLabel('每年重复').uncheck();
  await editor.getByLabel('备注').fill('小屏备注完整保留');
  const save = editor.getByRole('button', { name: '保存' });
  await expect.soft(save).toBeInViewport({ ratio: 1 });
  await save.click();
  await expect(editor).toHaveCount(0);
  const card = await openAnniversaryDetails(page, '小屏完整编辑');
  await expect(card.getByLabel('纪念日详情：小屏完整编辑').locator('time')).toHaveAttribute('datetime', '2024-02-29');
  await expect(card.getByText('小屏备注完整保留')).toBeVisible();
});

test('旧备份恢复按计时方式展示，长文案换行，画廊翻面与编辑删除重算', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.clock.setFixedTime(new Date('2026-11-19T12:00:00+08:00'));
  await page.goto('/');
  const longName = '在一起的每一个普通日子'.repeat(5).slice(0, 60);
  const longNote = '这一段备注用于检查长文换行与滚动。'.repeat(20);
  const fixture = [
    legacy,
    { ...legacy, id: 2, name: '生日', date: '2000-06-28', theme: '生日', icon: '🎂', note: '', createdAt: 2 },
    { ...legacy, id: 3, name: '第一次旅行', date: '2025-06-24', theme: '生活', yearly: false, timingMode: 'cumulative', note: '', createdAt: 3 },
    { ...legacy, id: 4, name: longName, date: '1990-11-08', theme: '生日', note: longNote, createdAt: 4 },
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
  await expect(cards).toHaveCount(4);
  for (const [name, count] of [['生日', '221'], ['在一起', '619'], ['第一次旅行', '514']]) {
    await expect(card(name).locator('.ann-polaroid-days strong')).toHaveText(count);
  }
  for (const width of [360, 393]) {
    await page.setViewportSize({ width, height: 852 });
    await expect(page.locator('body')).toHaveJSProperty('scrollWidth', width);
    await expect(anniversaryGallery(page)).toBeInViewport({ ratio: 1 });
  }

  let detail = await openAnniversaryDetails(page, longName);
  await expect(detail.locator('.ann-back-story time').nth(0)).toHaveAttribute('datetime', '2027-11-08');
  await expect(detail.locator('.ann-back-story time').nth(1)).toHaveAttribute('datetime', '1990-11-08');
  await expect(detail.locator('.ann-polaroid-back')).not.toContainText('每年重复');
  await expect(detail.locator('.ann-polaroid-back')).not.toContainText('单次');
  await expect(detail.locator('.ann-back-note')).toHaveText(longNote);
  expect(await detail.locator('.ann-polaroid-back').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

  await addAnniversary(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: '关闭弹窗' })).toBeVisible();
  await expect(dialog.getByRole('group', { name: '计时方式' })).toBeVisible();
  await dialog.getByLabel('纪念日名称').fill('当天事项');
  await dialog.getByLabel('每年重复').uncheck();
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card('当天事项').locator('.ann-polaroid-days')).toHaveText('今天');

  detail = await openAnniversaryDetails(page, '当天事项');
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

  detail = await openAnniversaryDetails(page, '在一起');
  await detail.getByRole('button', { name: '编辑', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '正计时', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByLabel('每年重复')).toBeChecked();
  await dialog.getByRole('button', { name: '倒计时', exact: true }).click();
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await openAnniversary(page);
  await expect(card('在一起').locator('.ann-polaroid-days')).toHaveText('112天后');
});

for (const operation of ['save', 'remove'] as const) {
  test(`anniversary ${operation}: busy close attempt cannot lock dialog after a failed write`, async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await open(page);
    await addAnniversary(page).click();
    await page.getByLabel('纪念日名称').fill('关闭守护测试');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await openAnniversaryDetails(page, '关闭守护测试');
    const action = page.getByRole('button', { name: operation === 'save' ? '编辑' : '删除', exact: true });
    const closeName = '关闭弹窗';
    await action.click();
    await page.evaluate(async operation => {
      const path = '/src/data/database.ts';
      const { anniversaryRepository } = await import(path);
      anniversaryRepository[operation] = () => new Promise((_, reject) => {
        (window as unknown as { failWrite: () => void }).failWrite = () => reject(new Error('Synthetic delayed failure'));
      });
    }, operation);
    const dialog = page.getByRole('dialog');
    if (operation === 'save') await page.getByLabel('纪念日名称').fill('未保存的修改');
    await dialog.getByRole('button', { name: operation === 'save' ? '保存' : '删除', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    await expect(dialog).toBeVisible();
    await page.evaluate(() => (window as unknown as { failWrite: () => void }).failWrite());
    await expect(dialog.getByRole('alert')).toContainText(operation === 'save' ? '保存失败' : '删除失败');
    await page.keyboard.press('Escape');
    if (operation === 'save') await dialog.getByRole('button', { name: '放弃修改', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await action.click();
    await expect(dialog).toBeVisible();
    await dialog.evaluate((el, { operation, closeName }) => {
      el.querySelector<HTMLButtonElement>(`[aria-label="${closeName}"]`)!.click();
      if (operation === 'save') el.querySelector('form')!.requestSubmit();
      else Array.from(el.querySelectorAll('button')).find(button => button.textContent === '删除')!.click();
    }, { operation, closeName });
    await page.waitForTimeout(350);
    await expect(dialog).toBeVisible();
    await page.evaluate(() => (window as unknown as { failWrite: () => void }).failWrite());
    await expect(dialog.getByRole('alert')).toContainText(operation === 'save' ? '保存失败' : '删除失败');
    await dialog.getByRole('button', { name: closeName, exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await action.click();
    await page.locator('.modal-backdrop').click({ position: { x: 20, y: 20 } });
    await expect(dialog).toHaveCount(0);
  });
}
