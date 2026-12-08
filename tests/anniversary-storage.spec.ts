import { openTodos } from './task-actions';
import { addAnniversary, anniversaryCard, chooseDate, openAnniversary, openAnniversaryDetails } from './anniversary-actions';
import { test, expect, type Page } from '@playwright/test';
import { decodeBackup, encodeBackup, makeBackup, mergeBackup } from '../src/data/backupModel';

async function open(page: Page) {
  await page.goto('/');
  await openAnniversary(page);
  await expect(addAnniversary(page)).toBeEnabled();
}
async function failNextRead(page: Page) {
  await page.evaluate(async () => {
    const modulePath = '/src/data/database.ts';
    const { anniversaryRepository: repo } = await import(modulePath);
    const all = repo.all;
    repo.all = () => { repo.all = all; return Promise.reject(new Error('Injected post-commit read failure')); };
  });
}
async function rows(page: Page) {
  return page.evaluate(async () => {
    const modulePath = '/src/data/database.ts';
    return (await import(modulePath)).anniversaryRepository.all();
  });
}
async function fill(page: Page, name: string) {
  await addAnniversary(page).click();
  const dialog = page.getByRole('dialog', { name: '新增纪念日', exact: true });
  await dialog.getByLabel('纪念日名称').fill(name);
  await chooseDate(dialog, '2026-10-23');
  return dialog;
}

async function idbSnapshot(page: Page) {
  return page.evaluate(async () => {
    const request = indexedDB.open('little-days');
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const result: Record<string, unknown> = {};
    for (const name of ['todos', 'categories']) {
      const tx = db.transaction(name, 'readonly');
      const store = tx.objectStore(name);
      const get = store.getAll();
      const entries = await new Promise<unknown[]>((resolve, reject) => {
        get.onsuccess = () => resolve(get.result);
        get.onerror = () => reject(get.error);
      });
      result[name] = {
        keyPath: store.keyPath,
        autoIncrement: store.autoIncrement,
        indexes: Array.from(store.indexNames).map(key => {
          const index = store.index(key);
          return { name: index.name, keyPath: index.keyPath, unique: index.unique, multiEntry: index.multiEntry };
        }),
        rows: entries,
      };
    }
    const version = db.version;
    const stores = Array.from(db.objectStoreNames);
    db.close();
    return { version, stores, tables: result };
  });
}

test('新增提交成功后刷新失败：明确已保存，刷新重试不会重复新增', async ({ page }) => {
  await open(page);
  const dialog = await fill(page, '只收藏一次');
  await failNextRead(page);
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await rows(page)).toHaveLength(1);
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('alert')).toContainText('已保存');
  await page.getByRole('button', { name: '重试', exact: true }).click();
  await expect(page.getByRole('alert')).not.toBeVisible();
  await expect(page.getByTestId('anniversary-card')).toHaveCount(1);
  await page.reload();
  await openAnniversary(page);
  await expect(page.getByTestId('anniversary-card')).toHaveCount(1);
});

test('删除提交成功后刷新失败：明确已删除并提供只读重试', async ({ page }) => {
  await open(page);
  const dialog = await fill(page, '只删除一次');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await openAnniversaryDetails(page, '只删除一次');
  await page.getByRole('button', { name: '删除', exact: true }).click();
  await failNextRead(page);
  await page.getByRole('dialog', { name: '删除纪念日' }).getByRole('button', { name: '删除', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await rows(page)).toHaveLength(0);
  await expect(page.getByRole('dialog', { name: '删除纪念日', exact: true })).not.toBeVisible();
  await expect(page.getByRole('alert')).toContainText('已删除');
  await page.getByRole('button', { name: '重试', exact: true }).click();
  await expect(page.getByRole('alert')).not.toBeVisible();
  await expect(page.getByTestId('anniversary-card')).toHaveCount(0);
});

test('写入真正失败保留草稿，重试保存仅产生一条记录', async ({ page }) => {
  await open(page);
  const dialog = await fill(page, '可恢复的草稿');
  await page.evaluate(async () => {
    const modulePath = '/src/data/database.ts';
    const { anniversaryRepository: repo } = await import(modulePath);
    const save = repo.save;
    repo.save = () => { repo.save = save; return Promise.reject(new Error('Injected write failure')); };
  });
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('保存失败');
  await expect(dialog.getByLabel('纪念日名称')).toHaveValue('可恢复的草稿');
  expect(await rows(page)).toHaveLength(0);
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(await rows(page)).toHaveLength(1);
});

test('同一事件循环连续提交时仅提交一次', async ({ page }) => {
  await open(page);
  const dialog = await fill(page, '防止连续提交');
  await page.evaluate(async () => {
    const modulePath = '/src/data/database.ts';
    const { anniversaryRepository: repo } = await import(modulePath);
    const save = repo.save;
    repo.save = async (value: unknown) => { await new Promise(resolve => setTimeout(resolve, 100)); return save(value); };
  });
  await dialog.locator('form').evaluate(form => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await expect(dialog).not.toBeVisible();
  expect(await rows(page)).toHaveLength(1);
});

test('首次读取失败禁新增，切换模块后恢复并保留旧记录', async ({ page }) => {
  await open(page);
  const dialog = await fill(page, '之前的收藏');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await openTodos(page);
  await page.evaluate(async () => {
    const modulePath = '/src/data/database.ts';
    const { anniversaryRepository: repo } = await import(modulePath);
    repo.all = Object.assign(() => Promise.reject(new Error('Injected initial read failure')), { restore: repo.all });
  });
  await openAnniversary(page);
  await expect(page.getByRole('alert')).toContainText('暂时无法读取纪念日');
  await expect(addAnniversary(page)).toHaveCount(0);
  await page.evaluate(async () => {
    const modulePath = '/src/data/database.ts';
    const { anniversaryRepository: repo } = await import(modulePath);
    repo.all = repo.all.restore;
  });
  await openTodos(page);
  await openAnniversary(page);
  await expect(addAnniversary(page)).toBeEnabled();
  await expect(page.getByTestId('anniversary-card')).toContainText('之前的收藏');
});

test('v3→v4完整保留既有表字段、主键、自定义分类和所有索引', async ({ page }) => {
  await page.route('**/migration-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Migration</title>' }));
  await page.goto('/migration-fixture');
  await page.evaluate(async () => {
    const request = indexedDB.open('little-days', 30);
    request.onupgradeneeded = () => {
      const db = request.result;
      const todos = db.createObjectStore('todos', { keyPath: 'id', autoIncrement: true });
      for (const name of ['date', 'completed', 'createdAt', 'categoryId']) todos.createIndex(name, name);
      const categories = db.createObjectStore('categories', { keyPath: 'id' });
      categories.createIndex('key', 'key', { unique: true });
      categories.createIndex('createdAt', 'createdAt');
      categories.put({ id: 'life', name: '生活', key: '生活', builtin: true, createdAt: 1, opaque: { preserve: ['分类', 2] } });
      categories.put({ id: 'custom-42', name: '自定义珍藏', key: '自定义珍藏', builtin: false, createdAt: 123456, opaque: '原分类字段' });
      todos.put({ id: 42, text: '保留原有待办', date: '2026-10-23', completed: true, categoryId: 'custom-42', createdAt: 123456, favorite: true, time: '09:05', decoration: { version: 1, seed: 123, illustrationId: 'flower', stickerId: 'heart', theme: 'rose' }, opaque: { preserve: ['待办', false] } });
      todos.put({ id: 43, text: '未完成待办', date: '2027-01-01', completed: false, categoryId: 'life', createdAt: 123457, favorite: false, time: '23:59', decoration: { version: 1, seed: 456, illustrationId: 'heart', stickerId: 'cherries', theme: 'sage' } });
    };
    await new Promise<void>((resolve, reject) => {
      request.onsuccess = () => { request.result.close(); resolve(); };
      request.onerror = () => reject(request.error);
    });
  });
  const before = await idbSnapshot(page);
  expect(before.version).toBe(30);
  await page.evaluate(async () => {
    const modulePath = '/src/data/database.ts';
    const repo = (await import(modulePath)).anniversaryRepository;
    await repo.save({ name: '迁移后新增', date: '2026-10-23', yearly: true, theme: '生活', color: 'pink', icon: '♡', note: '', createdAt: 0, updatedAt: 0 });
  });
  const after = await idbSnapshot(page);
  expect(after.version).toBe(40);
  expect(after.stores).toEqual(['anniversaries', 'categories', 'todos']);
  expect(after.tables).toEqual(before.tables);
  await page.reload();
  expect((await idbSnapshot(page)).tables).toEqual(before.tables);
});

test('anniversary image fields survive backup and merge', () => {
  const record = {
    id: 1, name: '纪念日', date: '2020-02-29', theme: '恋爱' as const, note: '原有备注', icon: '♡',
    yearly: true, color: 'pink' as const, createdAt: 1, updatedAt: 2,
    backgroundImage: 'data:image/jpeg;base64,YWJj', backgroundX: 25, backgroundY: 75,
  };
  const records = { categories: [], todos: [], anniversaries: [record], period: null };
  const backup = decodeBackup(encodeBackup(makeBackup(records, '0.2.1')));
  expect(backup.records.anniversaries[0]).toEqual(record);
  const merged = mergeBackup({ ...records, anniversaries: [] }, backup.records);
  expect(merged.records.anniversaries[0]).toEqual(record);
  const old = { ...record, backgroundImage: undefined, backgroundX: undefined, backgroundY: undefined };
  expect(decodeBackup(encodeBackup(makeBackup({ ...records, anniversaries: [old] }, '0.2.1'))).records.anniversaries).toHaveLength(1);
});

test('photo upload, pan, failed save, backup restore and removal preserve the square preview and crop position', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await openAnniversary(page);
  await addAnniversary(page).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('纪念日名称').fill('照片裁切示例');
  await dialog.getByRole('button', { name: '保存' }).click();
  await expect(dialog).toHaveCount(0);
  const eventName = '照片裁切示例';
  const card = anniversaryCard(page, eventName);
  await expect(card.getByRole('img', { name: eventName })).toHaveCount(0);
  await (await openAnniversaryDetails(page, eventName)).getByRole('button', { name: '照片', exact: true }).click();
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 480; canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#b77449'; ctx.fillRect(0, 0, 240, 160);
    ctx.fillStyle = '#624a65'; ctx.fillRect(240, 0, 240, 160);
    return canvas.toDataURL().split(',')[1];
  });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'crop.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const preview = dialog.locator('.ann-art');
  await preview.locator('img').evaluate(img => (img as HTMLImageElement).decode());
  const box = (await preview.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(1, 2);
  const previewRatio = await preview.evaluate(el => el.clientWidth / el.clientHeight);
  const x = dialog.getByRole('slider', { name: '水平' });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(Number(await x.inputValue())).toBeLessThan(50);
  await x.fill('24');
  await dialog.getByRole('slider', { name: '垂直' }).fill('73');
  await expect(preview.locator('img')).toHaveCSS('object-position', '24% 73%');
  await dialog.getByRole('button', { name: '关闭弹窗' }).click();
  await expect(dialog.getByRole('alert')).toContainText('未保存');
  await dialog.getByRole('button', { name: '继续编辑' }).click();
  await page.evaluate(async () => {
    const path = '/src/data/database.ts';
    const { anniversaryRepository } = await import(path);
    const save = anniversaryRepository.save;
    anniversaryRepository.save = () => new Promise((_, reject) => {
      anniversaryRepository.save = save;
      window.addEventListener('test-fail-photo-write', () => reject(new Error('Synthetic photo save failure')), { once: true });
    });
  });
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByRole('button', { name: '保存中…' })).toBeDisabled();
  await dialog.getByRole('button', { name: '关闭弹窗' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('test-fail-photo-write')));
  await expect(dialog.getByRole('alert')).toContainText('图片保存失败');
  await expect(preview.locator('img')).toHaveCSS('object-position', '24% 73%');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const photo = card.getByRole('img', { name: eventName });
  await expect(photo).toHaveCSS('object-position', '24% 73%');
  await expect(photo).toHaveCSS('object-fit', 'cover');
  const [cropWidth, cropHeight] = await card.locator('.ann-polaroid-photo').evaluate(el => [el.clientWidth, el.clientHeight]);
  expect(Math.abs(cropWidth - cropHeight * previewRatio)).toBeLessThanOrEqual(1);
  const before = await photo.getAttribute('src');

  await page.evaluate(async () => {
    const models = '/src/data/backupModel.ts', storage = '/src/data/backup.ts';
    const { decodeBackup } = await import(models);
    const { exportBackup, restoreBackup } = await import(storage);
    await restoreBackup(decodeBackup((await exportBackup()).json), 'replace');
  });
  await page.reload();
  await openAnniversary(page);
  await expect(photo).toHaveAttribute('src', before!);
  await expect(photo).toHaveCSS('object-position', '24% 73%');
  await (await openAnniversaryDetails(page, eventName)).getByRole('button', { name: '照片', exact: true }).click();
  await dialog.getByRole('button', { name: '移除照片' }).click();
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(photo).toHaveCount(0);
  await expect(card.locator('.ann-polaroid-stamp')).toBeAttached();
});
