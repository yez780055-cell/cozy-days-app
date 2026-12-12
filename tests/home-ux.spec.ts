import { execFileSync } from 'node:child_process';
import { test, expect, type Page } from '@playwright/test';
import { addAnniversary, anniversaryGallery, chooseDate, openAnniversary } from './anniversary-actions';
import { anniversaryEntrance, islandHome, periodEntrance, returnToIsland, todoEntrance } from './island-actions';
import { openCycleInfo, openPeriod, openPeriodCalendar, openPeriodPlant, periodCalendar } from './period-actions';
import { openTodos, selectTodoDate, taskAction } from './task-actions';
import { resolveDecoration } from '../src/features/todo/decorations';

test.use({ timezoneId: 'Asia/Shanghai' });

const homeDistDir = 'artifacts/home-ux-dist';

test.describe('dist build & home island navigation', () => {
  test.beforeAll(() => {
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', homeDistDir], {
      env: { ...process.env, VITE_CLOUDBASE_ENABLED: 'false' },
      stdio: 'pipe',
    });
  });

  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-19T12:00:00+08:00'));
    await page.route('http://cozy-days.test/**', async route => {
      const path = new URL(route.request().url()).pathname;
      try { await route.fulfill({ path: homeDistDir + (path === '/' ? '/index.html' : path) }); }
      catch { await route.fulfill({ status: 404 }); }
    });
    await page.goto('http://cozy-days.test/');
  });

  test('触屏手账翻页、桌灯与减少动态效果', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const lamp = page.getByRole('button', { name: '桌灯' });
    await lamp.click();
    await expect(lamp).toHaveAttribute('aria-pressed', 'false');
    await todoEntrance(page).click();
    const canvas = page.locator('.island-sky canvas');
    await expect(canvas).toBeAttached();
    await expect(page.locator('.todo-book-backdrop')).toHaveCount(0);
    await page.getByRole('button', { name: '手账下一天' }).click();
    await expect(page.getByRole('button', { name: '当前筛选日期：11月20日' })).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const box = (await page.getByRole('group', { name: '手账翻页' }).boundingBox())!;
    await page.mouse.move(box.x + box.width * .38, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * .72, box.y + box.height / 2);
    await page.mouse.up();
    await expect(page.getByRole('button', { name: '按日期筛选' })).toBeVisible();
    await page.getByRole('button', { name: '回小岛' }).click();
    await expect(lamp).toHaveAttribute('aria-pressed', 'false');
  });

  test.describe('3D 小岛触控', () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

    for (const [name, x, y, asset] of [
      ['纪念日', 193, 332, 'anniversary-arch.webp'],
      ['生理期', 287, 364, 'period-plant.webp'],
    ] as const) {
      test(`${name}推近后显示原内页，返回沿用同一画布`, async ({ page }) => {
        await expect(anniversaryEntrance(page)).toBeInViewport();
        const canvas = await page.locator('.island-sky canvas').elementHandle();
        const stage = page.locator('.object-approach');
        const backdrop = stage.locator('.world-stage-backdrop-frame img');
        // Inspect both moves at a fixed point even on slow software WebGL.
        const now = await page.evaluate(() => Date.now());
        await page.clock.install({ time: new Date(now) });
        await page.clock.pauseAt(new Date(now + 1500));
        await page.touchscreen.tap(x, y);
        await expect(stage).toBeAttached();
        await page.clock.fastForward(550);
        await expect(backdrop).toBeHidden();
        await expect(stage).toHaveCSS('clip-path', 'none');
        await expect(stage).toHaveCSS('transform', 'none');
        await expect(backdrop).toHaveAttribute('src', new RegExp(asset + '$'));
        await page.clock.fastForward(700);
        const inner = name === '纪念日' ? anniversaryGallery(page) : page.getByRole('region', { name: '生理期页面' });
        await expect(inner).toBeVisible();
        await expect(backdrop).toBeVisible();
        if (name === '纪念日') await page.touchscreen.tap(47, 34);
        else await page.goBack();
        await expect(stage).toHaveClass(/world-object-stage--closing/);
        await page.clock.fastForward(400);
        await expect(stage).toHaveCSS('clip-path', 'none');
        await page.clock.fastForward(600);
        await expect(stage).toHaveCount(0);
        expect(await canvas!.evaluate(el => el === document.querySelector('.island-sky canvas'))).toBeTruthy();
        await page.touchscreen.tap(x, y);
        await expect(stage).toBeAttached();
        await page.clock.fastForward(500);
        await page.goBack();
        await expect(stage).toHaveClass(/world-object-stage--closing/);
        await page.clock.fastForward(1000);
        await expect(stage).toHaveCount(0);
        await expect(periodEntrance(page)).toBeInViewport();
      });
    }

    test('点实体手账在原场景开书，原待办布局保持完整，支持再次进入和中途返回', async ({ page }) => {
      const canvas = page.locator('.island-sky canvas');
      await expect(todoEntrance(page)).toBeInViewport();
      const original = await canvas.elementHandle();
      await page.touchscreen.tap(130, 402);
      const list = page.getByRole('region', { name: '待办页面' });
      await expect(list).toBeVisible();
      const bounds = (await list.boundingBox())!;
      expect(bounds.y).toBeCloseTo(844 * .182, 0);
      expect(bounds.height).toBeGreaterThan(844 * .72);
      expect(bounds.x).toBeCloseTo(390 * .058, 0);
      await expect(list).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(page.locator('.todo-book-backdrop')).toHaveCount(0);
      await page.getByRole('button', { name: '回小岛' }).tap();
      await expect(islandHome(page)).toBeVisible();
      expect(await original!.evaluate(el => el === document.querySelector('.island-sky canvas'))).toBeTruthy();
      await todoEntrance(page).tap();
      await page.locator('.live-island').waitFor({ state: 'attached' });
      await page.goBack();
      await expect(todoEntrance(page)).toBeInViewport();
    });
  });

  test('WebGL 不可用时保留原小岛和导航', async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind === 'webgl2' ? null : original.apply(this, [kind, ...args]);
      } as typeof original;
    });
    await page.reload();
    await expect(page.locator('.world25d-base-img')).toHaveJSProperty('complete', true);
    expect(await page.locator('.world25d-base-img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await todoEntrance(page).click();
    await expect(page.locator('.todo-book-backdrop')).toBeVisible();
    await returnToIsland(page);
  });

  for (const [width, height] of [[360, 740], [393, 852]]) {
    test(`首页导航、默认字体与光影设置 (${width}x${height})`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const errors: string[] = [];
      page.on('pageerror', err => errors.push(err.message));

      for (const entrance of [todoEntrance(page), anniversaryEntrance(page), periodEntrance(page)]) {
        await expect(entrance).toBeInViewport();
        const box = (await entrance.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        await entrance.focus();
        await expect(entrance).toBeFocused();
      }
      const canvas = page.locator('.island-sky canvas');
      await expect(canvas).toBeVisible();
      expect(await canvas.evaluate(el => !!(el as HTMLCanvasElement).getContext('webgl2'))).toBe(true);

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
      await expect(page.getByText(/记录保存在本机/)).toBeVisible();
      await expect(page.getByRole('button', { name: /数据备份与恢复/ })).toBeVisible();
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
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      expect(errors).toEqual([]);
    });
  }

  test('小岛入口可查看跨日待办、最近纪念日与逾期生理期统计', async ({ page }) => {
    await openTodos(page);
    await expect(page.locator('.todo-empty-card')).toBeVisible();
    await page.getByRole('button', { name: '新增待办', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: '新建待办' });
    await dialog.getByRole('textbox', { name: '待办内容' }).fill('昨天的待办');
    await selectTodoDate(page, '2026-11-18');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: '按日期筛选', exact: true }).click();
    await expect(page.getByRole('button', { name: /11月18日 周三/ }).locator('.todo-week-dot')).toHaveAttribute('data-state', 'open');

    await openPeriod(page);
    const cal = periodCalendar(page);
    await cal.getByRole('button', { name: '上个月', exact: true }).click();
    await cal.getByRole('button', { name: '上个月', exact: true }).click();
    await cal.getByRole('button', { name: /^2026-09-01/ }).click();
    await page.getByRole('button', { name: '记为经期', exact: true }).click();
    const picker = page.getByRole('dialog', { name: '选择经期结束日期' });
    await picker.getByRole('button', { name: /^2026-09-05/ }).click();
    await picker.getByRole('button', { name: '保存', exact: true }).click();
    await expect(picker).toHaveCount(0);
    await openCycleInfo(page);
    const summary = page.getByRole('region', { name: '周期统计' });
    await expect(summary).toContainText('基于默认周期设置');
    await expect(summary).toContainText('预测日期已过');
    await expect(summary).toContainText('不用于避孕或诊断');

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
});

async function addQuickTodo(page: Page, text: string) {
  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  await page.getByRole('textbox', { name: '待办内容' }).fill(text);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function idbTodos(page: Page) {
  return page.evaluate(() => new Promise<any[]>((resolve, reject) => {
    const r = indexedDB.open('little-days');
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction('todos'), q = tx.objectStore('todos').getAll();
      tx.oncomplete = () => { db.close(); resolve(q.result); };
      tx.onerror = () => reject(tx.error);
    };
  }));
}

test('随机装饰修复旧字段与预设分类不被已保存列表覆盖', async ({ page }) => {
  for (let seed = 0; seed < 200; seed++) {
    const value = resolveDecoration('一件小事', { seed, stickerId: 'star', illustrationId: 'sparkle', theme: 'sage' });
    expect(['star', 'sparkle']).not.toContain(value.stickerId);
    expect(['star', 'sparkle']).not.toContain(value.illustrationId);
    expect(value).toMatchObject({ seed, theme: 'sage' });
    expect(resolveDecoration('一件小事', value)).toEqual(value);
  }

  await page.route('**/saved-category-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>isolated</title>' }));
  await page.goto('/saved-category-fixture');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('little-days', 30);
    request.onupgradeneeded = () => {
      const todos = request.result.createObjectStore('todos', { keyPath: 'id', autoIncrement: true });
      for (const key of ['date', 'completed', 'createdAt', 'categoryId']) todos.createIndex(key, key);
      const categories = request.result.createObjectStore('categories', { keyPath: 'id' });
      categories.createIndex('key', 'key', { unique: true });
      categories.createIndex('createdAt', 'createdAt');
    };
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('categories', 'readwrite');
      tx.objectStore('categories').put({ id: 'mine', name: '我的日常', key: '我的日常', builtin: false, createdAt: 42 });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }));
  await page.goto('/');
  await openTodos(page);
  await expect(page.getByRole('button', { name: '分类：我的日常', exact: true })).toBeVisible();
  for (const name of ['工作', '生活', '学习', '购物']) {
    await expect(page.getByRole('button', { name: `分类：${name}`, exact: true })).toHaveCount(0);
  }
  await addQuickTodo(page, '使用自己的分类');
  expect((await idbTodos(page))[0].categoryId).toBe('mine');
});

test('UTC+14 时区有效与无效日期校验', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'Pacific/Kiritimati' });
  const page = await context.newPage();
  await page.goto('/');
  const checked = await page.evaluate(async () => {
    const path = '/src/features/todo/dates.ts';
    const { isDateKey, toDateKey } = await import(path);
    return {
      invalid: isDateKey('2026-02-30'),
      valid: isDateKey('2026-02-28'),
      kiritimatiKey: toDateKey(new Date('2026-01-01T00:30:00+14:00')),
    };
  });
  expect(checked).toEqual({ invalid: false, valid: true, kiritimatiKey: '2026-01-01' });

  await openTodos(page);
  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  await page.getByRole('textbox', { name: '待办内容' }).fill('跨时区计划');
  await selectTodoDate(page, '2026-02-28');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '编辑：跨时区计划', exact: true })).toBeVisible();
  await context.close();
});

test('焦点陷阱、短屏 360×440 表单、保存失败阻塞关闭与多层确认层级', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await openTodos(page);
  const openEditor = page.getByRole('button', { name: '新增待办', exact: true });
  await openEditor.click();
  const dialog = page.getByRole('dialog');
  const text = dialog.getByRole('textbox', { name: '待办内容' });
  const close = dialog.getByRole('button', { name: '取消', exact: true });
  const save = dialog.getByRole('button', { name: '保存', exact: true });
  await expect(text).toBeFocused();
  await expect.soft(text).toHaveCSS('font-size', '16px');
  expect.soft((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await text.fill('保留表单内容');
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('alert')).toContainText('还有未保存的修改');
  await dialog.getByRole('button', { name: '继续编辑' }).click();
  await expect(text).toBeFocused();
  await save.focus();
  await page.keyboard.press('Tab');
  await expect(text).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(save).toBeFocused();

  await page.setViewportSize({ width: 360, height: 440 });
  await expect.soft(save).toBeInViewport({ ratio: 1 });
  await dialog.getByRole('button', { name: '选择归属日期' }).click();
  const days = dialog.locator('.calendar-day');
  expect.soft(await days.evaluateAll(items => Math.min(...items.map(i => i.getBoundingClientRect().width)))).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: '放弃修改' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(openEditor).toBeFocused();

  // Pending write blocks dismiss & failed save can retry
  await page.evaluate(async () => {
    const path = '/src/data/database.ts';
    const { todoRepository } = await import(path);
    const original = todoRepository.add;
    todoRepository.add = () => new Promise((_, reject) => {
      todoRepository.add = original;
      window.addEventListener('test-fail-todo-write', () => reject(new Error('Synthetic write failure')), { once: true });
    });
  });
  await openEditor.click();
  await text.fill('保存失败后继续');
  await save.click();
  await expect(dialog.getByRole('button', { name: '保存中…' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('test-fail-todo-write')));
  await expect(dialog.getByRole('alert')).toContainText('保存失败');
  await expect(text).toHaveValue('保存失败后继续');
  await save.click();
  await expect(dialog).toHaveCount(0);

  // Confirm modal stays centered above .undo-stack
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/?preview=1&scenario=delete');
  await expect(dialog).toBeVisible();
  const destroy = dialog.getByRole('button', { name: '删除', exact: true });
  await expect(destroy).toHaveCSS('background-color', 'rgb(146, 63, 55)');
  await destroy.click();
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  const layers = await page.evaluate(() => ({
    notice: Number(getComputedStyle(document.querySelector('.undo-stack')!).zIndex),
    sheet: Number(getComputedStyle(document.querySelector('.modal-backdrop')!).zIndex),
  }));
  expect(layers.sheet).toBeGreaterThan(layers.notice);
});

test('多条逆序/乱序独立撤销与超长文本自动换行及安全区', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await openTodos(page);
  for (const t of ['甲', '乙', '丙']) await addQuickTodo(page, t);
  const before = await idbTodos(page);
  await taskAction(page, '甲', 'delete');
  await taskAction(page, '乙', 'complete');
  await taskAction(page, '丙', 'delete');
  for (const t of ['丙', '乙', '甲']) {
    const notice = page.locator('.undo-toast').filter({ has: page.locator('small', { hasText: t }) });
    await notice.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(notice).toHaveCount(0);
  }
  await expect.poll(() => idbTodos(page)).toEqual(before);

  const longText = '这是需要正常换行的长待办内容'.repeat(6) + '\n' + 'verylongunbrokentask'.repeat(10);
  await addQuickTodo(page, longText);
  const btn = page.getByRole('button', { name: `编辑：${longText}`, exact: true });
  expect(await btn.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.addStyleTag({ content: ':root { --safe-bottom: 34px; }' });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(393);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`深浅色主题、交互与小岛动效顺滑 (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/');
    const quickAddBtn = page.getByRole('button', { name: '快速记一条待办', exact: true });
    await quickAddBtn.click();
    await expect(quickAddBtn).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('textbox', { name: '快速待办内容' }).fill(`动效验收-${colorScheme}`);
    await page.getByRole('button', { name: '添加', exact: true }).click();
    await expect(quickAddBtn).toHaveAttribute('aria-expanded', 'false');

    await openTodos(page);
    await taskAction(page, `动效验收-${colorScheme}`, 'complete');
    await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
    await openAnniversary(page);
    await addAnniversary(page).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

test('长列表滚动帧率稳定且 prefers-reduced-motion 正确降级动效', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/?preview=1&scenario=long');
  await expect(page.getByTestId('todo-card')).toHaveCount(20);
  const metrics = await page.evaluate(async () => {
    const area = document.querySelector<HTMLElement>('.task-area')!;
    const deltas: number[] = [];
    let last = performance.now();
    let step = 0;
    await new Promise<void>(resolve => {
      function tick(now: number) {
        deltas.push(now - last);
        last = now;
        step++;
        area.scrollTop = Math.min(area.scrollHeight, step * 18);
        if (step < 24) requestAnimationFrame(tick);
        else resolve();
      }
      requestAnimationFrame(tick);
    });
    const sorted = [...deltas].sort((a, b) => a - b);
    return { count: deltas.length, median: sorted[Math.floor(sorted.length / 2)], severeJank: deltas.filter(d => d > 65).length };
  });
  expect(metrics.count).toBeGreaterThanOrEqual(20);
  expect(metrics.median).toBeLessThan(35);
  expect(metrics.severeJank).toBeLessThanOrEqual(2);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await openTodos(page);
  const btnTransitionMs = await page.locator('.icon-button').first().evaluate(el => parseFloat(getComputedStyle(el).transitionDuration) * 1000);
  expect(btnTransitionMs).toBeLessThanOrEqual(1);
  const loadingAnimName = await page.evaluate(() => {
    const probe = document.createElement('p');
    probe.className = 'loading-message';
    document.body.appendChild(probe);
    const name = getComputedStyle(probe).animationName;
    probe.remove();
    return name;
  });
  expect(loadingAnimName).toBe('none');
  await addQuickTodo(page, '减动效验证');
  await expect(page.getByRole('button', { name: '编辑：减动效验证', exact: true })).toBeVisible();
});
