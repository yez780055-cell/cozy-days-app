import { anniversaryGallery, openAnniversary } from './anniversary-actions';
import { openPeriod } from './period-actions';
import { openTodos, selectTodoDate, selectTodoTime, showCompletedTodos, taskAction } from './task-actions';
import { test, expect, type Locator, type Page } from '@playwright/test';

async function addTodo(
  page: Page,
  text: string,
  options: { category?: string; time?: string; date?: string; favorite?: boolean } = {},
) {
  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新建待办', exact: true });
  await dialog.getByRole('textbox', { name: '待办内容' }).fill(text);
  if (options.category) {
    await dialog.getByRole('button', { name: '所属分类', exact: true }).click();
    await dialog.getByRole('group', { name: '选择所属分类' }).getByRole('button', { name: options.category, exact: true }).click();
  }
  if (options.date) await selectTodoDate(page, options.date);
  if (options.time) await selectTodoTime(page, options.time);
  if (options.favorite) await dialog.getByRole('button', { name: '收藏', exact: true }).click();
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

const card = (page: Page, text: string) =>
  page.getByTestId('todo-card').filter({ has: page.getByRole('button', { name: `编辑：${text}`, exact: true }) });

async function readIdb(page: Page) {
  return page.evaluate(() => new Promise<{ todos: any[]; categories: any[] }>((resolve, reject) => {
    const request = indexedDB.open('little-days');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction(['todos', 'categories'], 'readonly');
      const todos = tx.objectStore('todos').getAll(), categories = tx.objectStore('categories').getAll();
      tx.oncomplete = () => { db.close(); resolve({ todos: todos.result, categories: categories.result }); };
      tx.onerror = () => reject(tx.error);
    };
  }));
}

async function openCatManager(page: Page) {
  await page.getByRole('button', { name: '添加或管理分类', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '分类' })).toBeVisible();
}

async function closeDialog(page: Page) {
  await page.getByRole('button', { name: '关闭弹窗', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
}

async function dragCard(page: Page, element: Locator, dx: number, release = true) {
  await element.scrollIntoViewIfNeeded();
  const r = (await element.boundingBox())!;
  const x = r.x + r.width * (dx < 0 ? 0.75 : 0.25), y = r.y + r.height * 0.5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y, { steps: 12 });
  if (release) await page.mouse.up();
}

async function undoLast(page: Page) {
  const count = await page.locator('.undo-toast').count();
  await page.getByRole('button', { name: '撤销', exact: true }).last().click();
  await expect(page.locator('.undo-toast')).toHaveCount(count - 1);
}

test('新增、刷新保留、完成与准确撤销', async ({ page }) => {
  await page.goto('/');
  await openTodos(page);
  await addTodo(page, '已经完成的第一件');
  await addTodo(page, '需要准确撤销的第二件');
  await page.reload();
  await openTodos(page);
  await expect(card(page, '需要准确撤销的第二件')).toBeVisible();
  await taskAction(page, '已经完成的第一件', 'complete');
  await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
  await taskAction(page, '需要准确撤销的第二件', 'complete');
  await expect(page.getByRole('button', { name: '已完成 2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '撤销', exact: true }).last().click();
  await expect(page.getByRole('button', { name: '编辑：需要准确撤销的第二件', exact: true })).toBeVisible();
  await showCompletedTodos(page, 1);
  await expect(page.getByRole('button', { name: '编辑：已经完成的第一件', exact: true })).toBeVisible();
  await page.reload();
  await openTodos(page);
  await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
});

test('编辑多行内容、删除取消确认与删除失败重试', async ({ page }) => {
  await page.goto('/');
  await openTodos(page);
  await addTodo(page, '需要修改');
  await page.getByRole('button', { name: '编辑：需要修改', exact: true }).click();
  const editor = page.getByRole('dialog', { name: '编辑待办' });
  await editor.getByRole('textbox', { name: '待办内容' }).fill('修改后的第一行\n这是一段会自动换行的第二行任务内容');
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.locator('.task-content').filter({ hasText: '修改后的第一行' })).toBeVisible();
  await page.getByRole('button', { name: /^更多操作：修改后的第一行/ }).click();
  await closeDialog(page);
  await page.getByRole('button', { name: /^更多操作：修改后的第一行/ }).click();
  await page.getByRole('button', { name: /^删除：修改后的第一行/ }).click();
  const confirm = page.getByRole('dialog', { name: '删除待办' });
  await confirm.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByTestId('todo-card')).toHaveCount(1);

  await page.evaluate(async () => {
    const path = '/src/data/database.ts';
    const { todoRepository } = await import(path);
    const remove = todoRepository.remove;
    todoRepository.remove = async () => { todoRepository.remove = remove; throw new Error('Synthetic delete failure'); };
  });
  await page.getByRole('button', { name: /^更多操作：修改后的第一行/ }).click();
  await page.getByRole('button', { name: /^删除：修改后的第一行/ }).click();
  const deleteBtn = confirm.getByRole('button', { name: '删除', exact: true });
  await deleteBtn.click();
  await expect(confirm.getByRole('alert')).toContainText('保存失败');
  await expect(card(page, '修改后的第一行\n这是一段会自动换行的第二行任务内容')).toHaveCount(1);
  await expect(page.locator('.undo-toast')).toHaveCount(0);
  await deleteBtn.click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByTestId('todo-card')).toHaveCount(0);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.getByTestId('todo-card')).toHaveCount(1);
});

test('全部未完成、日历导航、空内容防护、离线新增及各模块互通', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-11-19T12:00:00'));
  await page.goto('/');
  await openTodos(page);
  const addButton = page.getByRole('button', { name: '新增待办', exact: true });
  await addButton.click();
  await expect(page.getByRole('textbox', { name: '待办内容' })).toBeFocused();
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeDisabled();
  await page.getByRole('textbox', { name: '待办内容' }).fill('   ');
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '放弃修改' }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(addButton).toBeFocused();

  await addTodo(page, '过去仍未完成', { date: '2026-11-01' });
  await addTodo(page, '未来的小计划', { date: '2026-12-01' });
  await addTodo(page, '随手记无日期');
  // Task-centered default view already shows all pending tasks including unscheduled ones
  await expect(card(page, '过去仍未完成')).toBeVisible();
  await expect(card(page, '未来的小计划')).toBeVisible();
  await expect(card(page, '随手记无日期')).toBeVisible();
  await page.getByRole('button', { name: '按日期筛选', exact: true }).click();
  await page.getByRole('button', { name: '选择日期', exact: true }).click();
  await page.getByRole('button', { name: '上个月', exact: true }).click();
  await page.getByRole('button', { name: '下个月', exact: true }).click();
  await page.getByRole('button', { name: '回到今天', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: '前一天', exact: true }).click();
  await addTodo(page, '默认归属浏览日期');
  await expect(card(page, '默认归属浏览日期')).toBeVisible();
  await page.getByRole('button', { name: '今天', exact: true }).click();
  await expect(card(page, '默认归属浏览日期')).toHaveCount(0);
  await page.getByRole('button', { name: /^全部/ }).first().click();
  await expect(card(page, '随手记无日期')).toBeVisible();

  await openPeriod(page);
  await expect(page.locator('.period-calendar')).toBeVisible();
  await page.getByRole('button', { name: '关闭抽屉', exact: true }).click();
  await openAnniversary(page);
  await expect(anniversaryGallery(page)).toBeVisible();
  await openTodos(page);

  await context.setOffline(true);
  await addTodo(page, '离线记下的一件小事');
  await expect(card(page, '离线记下的一件小事')).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await openTodos(page);
  await expect(card(page, '离线记下的一件小事')).toBeVisible();
});

test('分类管理（新增/改名/删入生活/防重名/防悬空）与计划时间跨日编辑', async ({ page }) => {
  await page.goto('/');
  await openTodos(page);
  for (const name of ['全部', '工作', '生活', '学习']) {
    await expect(page.getByRole('button', { name: `分类：${name}`, exact: true })).toBeVisible();
  }
  await openCatManager(page);
  await page.getByRole('textbox', { name: '分类名称' }).fill('旅行');
  await page.getByRole('button', { name: '添加', exact: true }).click();
  await expect(page.getByRole('button', { name: '修改分类：旅行', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '修改分类：旅行', exact: true }).click();
  await page.getByRole('textbox', { name: '分类名称' }).fill('灵感');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: '修改分类：灵感', exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: '分类名称' }).fill('工作');
  await page.getByRole('button', { name: '添加', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('分类名称已存在');
  await page.getByRole('button', { name: '关闭弹窗', exact: true }).click();
  await page.getByRole('button', { name: '放弃修改', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();

  await addTodo(page, '没有约定时间', { category: '生活' });
  await addTodo(page, '准备灵感清单', { category: '灵感', time: '09:30', favorite: true });
  await taskAction(page, '准备灵感清单', 'complete');
  await page.getByRole('button', { name: '分类：灵感', exact: true }).click();
  await openCatManager(page);
  await page.getByRole('button', { name: '删除分类：灵感', exact: true }).click();
  await expect(page.getByText('删除「灵感」后，相关待办将移入「生活」。')).toBeVisible();
  await page.getByRole('button', { name: '删除', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '分类', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '修改分类：灵感', exact: true })).toHaveCount(0);
  await closeDialog(page);
  await expect(page.getByRole('button', { name: '分类：全部', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.locator('.undo-toast')).toHaveCount(0);
  await expect.poll(async () => (await readIdb(page)).todos.find(t => t.text === '准备灵感清单')).toMatchObject({
    completed: false, categoryId: 'life', time: '09:30', favorite: true,
  });

  await page.getByRole('button', { name: '编辑：没有约定时间', exact: true }).click();
  const originalDate = (await readIdb(page)).todos.find(t => t.text === '没有约定时间').date;
  const nextDate = await page.evaluate(value => {
    const d = new Date(value + 'T12:00:00');
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, originalDate);
  await selectTodoDate(page, nextDate);
  await selectTodoTime(page, '14:20');
  await page.getByRole('button', { name: '所属分类', exact: true }).click();
  await page.getByRole('group', { name: '选择所属分类' }).getByRole('button', { name: '学习', exact: true }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: '按日期筛选', exact: true }).click();
  await page.getByRole('button', { name: '后一天', exact: true }).click();
  await expect(card(page, '没有约定时间').locator('time')).toHaveText('14:20');
  await page.getByRole('button', { name: '编辑：没有约定时间', exact: true }).click();
  await page.getByRole('button', { name: '选择时间', exact: true }).click();
  await page.getByRole('button', { name: '清除', exact: true }).click();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.reload();
  await openTodos(page);
  await page.getByRole('button', { name: /^全部/ }).first().click();
  await page.getByRole('button', { name: '分类：学习', exact: true }).click();
  const saved = (await readIdb(page)).todos.find(t => t.text === '没有约定时间');
  expect(saved).toMatchObject({ date: nextDate, categoryId: 'study' });
  expect(saved.time).toBeUndefined();
});

test('v2 旧任务迁移保留命名分类/完成/收藏，周条 44px 与长列表末端可触达', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.route('**/round2-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>migration</title>' }));
  await page.goto('/round2-fixture');
  const today = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  await page.evaluate(date => new Promise<void>((resolve, reject) => {
    const r = indexedDB.open('little-days', 20);
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore('todos', { keyPath: 'id', autoIncrement: true });
      for (const key of ['date', 'completed', 'createdAt']) s.createIndex(key, key);
    };
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction('todos', 'readwrite'), s = tx.objectStore('todos');
      s.put({ id: 1, text: '旧工作任务', date, completed: true, favorite: true, createdAt: 7, category: '工作' });
      s.put({ id: 2, text: '旧运动任务', date, completed: false, createdAt: 8, category: '运动', time: '9:05' });
      s.put({ id: 3, text: '旧无分类任务', date, completed: false, createdAt: 9 });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    r.onerror = () => reject(r.error);
  }), today);
  await page.goto('/');
  await openTodos(page);
  await expect(card(page, '旧无分类任务')).toBeVisible();
  const data = await readIdb(page);
  expect(data.todos).toHaveLength(3);
  expect(data.todos[0]).toMatchObject({ id: 1, createdAt: 7, date: today, categoryId: 'work', favorite: true, completed: true });
  expect(data.todos[2]).toMatchObject({ id: 3, createdAt: 9, categoryId: 'life' });
  expect(data.todos[2].time).toBeUndefined();

  await page.getByRole('button', { name: '按日期筛选', exact: true }).click();
  const week = page.getByRole('group', { name: '本周日期' });
  const targets = await week.getByRole('button').evaluateAll(buttons =>
    buttons.map(b => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)),
  );
  expect.soft(Math.min(...targets)).toBeGreaterThanOrEqual(44);
  for (let i = 0; i < 8; i++) await addTodo(page, `滚动验证${i + 1}`);
  await page.locator('.task-area').evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(card(page, '滚动验证8')).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(393);
});

test('滑动阈值、退场收缩、完整快照撤销与 10 秒跨模块倒计时', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await openTodos(page);
  await addTodo(page, '读一本喜欢的书', { favorite: true });
  await addTodo(page, '第二件小事');
  const first = card(page, '读一本喜欢的书'), shell = first.locator('..');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const r = indexedDB.open('little-days');
    r.onsuccess = () => {
      const db = r.result, tx = db.transaction('todos', 'readwrite'), store = tx.objectStore('todos'), get = store.get(1);
      get.onsuccess = () => store.put({ ...get.result, category: '生活', time: '09:30', sortOrder: 7 });
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }));
  await page.reload();
  await openTodos(page);
  const original = (await readIdb(page)).todos;
  const w = (await first.boundingBox())!.width;

  await expect(first.getByRole('checkbox')).toHaveCount(0);
  await dragCard(page, first, -40, false);
  await expect(shell).toHaveAttribute('data-offset', '-40');
  expect(await shell.locator('.swipe-rail--delete').evaluate(el => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0);
  await page.mouse.up();
  await expect(shell).toHaveAttribute('data-offset', '0');

  await dragCard(page, first, -100);
  await expect(shell).toHaveAttribute('data-offset', '-80');
  await page.getByRole('button', { name: '滑动删除：读一本喜欢的书', exact: true }).click();
  await expect(shell).toHaveAttribute('data-phase', 'exiting');
  await expect(first).toHaveCount(0);
  await undoLast(page);
  await expect(first).toBeVisible();
  expect((await readIdb(page)).todos).toEqual(original);
  expect(await page.locator('.task-list .task-content > strong').allTextContents()).toEqual(['读一本喜欢的书', '第二件小事']);

  // Drag past 50%/62% left still snaps without silent delete; drag right completes & restores
  await dragCard(page, first, -w * 0.62);
  await expect(shell).toHaveAttribute('data-offset', '-80');
  await dragCard(page, card(page, '第二件小事'), -35);
  await expect(shell).toHaveAttribute('data-offset', '0');
  await dragCard(page, first, w * 0.62);
  await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
  await undoLast(page);
  await expect(first).toBeVisible();
  await dragCard(page, first, w * 0.62);
  await showCompletedTodos(page, 1);
  await expect(first).toHaveClass(/task-card--done/);
  await dragCard(page, first, w * 0.62);
  await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toHaveCount(0);
  await expect(page.locator('.undo-toast').last()).toContainText('已恢复待办');
  await undoLast(page);
  await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
  await undoLast(page);
  await expect(first).toBeVisible();
  await expect(page.locator('.undo-toast')).toHaveCount(0);

  await page.clock.install();
  await taskAction(page, '读一本喜欢的书', 'complete');
  await expect(page.locator('.undo-progress i')).toHaveCSS('animation-duration', '10s');
  await openAnniversary(page);
  await page.clock.fastForward(6000);
  await openTodos(page);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeEnabled();
  await page.clock.fastForward(4500);
  await expect(page.locator('.undo-toast')).toHaveCount(0);
});

test('快速连续退场隔离、真实触控纵滑不误触与减少动效滑动撤销', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await openTodos(page);
  await addTodo(page, '甲');
  await addTodo(page, '乙');
  for (let i = 0; i < 8; i++) await addTodo(page, `滚动任务${i}`);

  const a = card(page, '甲'), b = card(page, '乙'), exiting = a.locator('..');
  await dragCard(page, a, -(await a.boundingBox())!.width * 0.65);
  await exiting.evaluate(shell => {
    const observer = new MutationObserver(() => {
      if (shell.dataset.phase !== 'exiting') return;
      for (const anim of shell.getAnimations({ subtree: true })) {
        if (anim.constructor === Animation) anim.pause();
      }
      observer.disconnect();
    });
    observer.observe(shell, { attributes: true, attributeFilter: ['data-phase'] });
  });
  await page.getByRole('button', { name: '滑动删除：甲', exact: true }).click();
  await expect(exiting).toHaveAttribute('data-phase', 'exiting');
  await dragCard(page, b, (await b.boundingBox())!.width * 0.65, false);
  await expect(b.locator('..')).toHaveAttribute('data-phase', 'dragging');
  await exiting.evaluate(shell => {
    for (const anim of shell.getAnimations({ subtree: true })) {
      if (anim.playState === 'paused') anim.play();
    }
  });
  await page.mouse.up();
  await expect(a).toHaveCount(0);
  await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
  await expect(page.locator('.undo-toast')).toHaveCount(2);
  const undoB = page.locator('.undo-toast').filter({ hasText: '乙' });
  await undoB.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(undoB).toHaveCount(0);
  await expect(card(page, '乙')).toBeVisible();

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const r = (await page.locator('.task-area').boundingBox())!;
  const x = r.x + r.width * 0.45, y = r.y + r.height - 25;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 3, y: y - i * 14 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.locator('.task-area').evaluate(el => el.scrollTop)).toBeGreaterThan(60);
  await page.locator('.task-area').evaluate(el => { el.scrollTop = 0; });
  const target = card(page, '乙');
  const box = (await target.boundingBox())!;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * 0.7, y: box.y + box.height * 0.5 }] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x + box.width * 0.7 - i * 10, y: box.y + box.height * 0.5 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(target.locator('..')).toHaveAttribute('data-offset', '-80');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedCard = card(page, '滚动任务0');
  const rw = (await reducedCard.boundingBox())!.width;
  await expect(reducedCard.getByRole('checkbox')).toHaveCount(0);
  await dragCard(page, reducedCard, rw * 0.62);
  await expect(page.getByRole('button', { name: '已完成 1', exact: true })).toBeVisible();
  await undoLast(page);
  await expect(reducedCard).toBeVisible();
});

test('状态预览、键盘可视高度模拟、减少动效偏好与桌面设备切换', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?preview=1&scenario=empty');
  const select = page.getByLabel('开发状态', { exact: true });
  await select.selectOption('completed');
  await expect(page.getByRole('button', { name: '已完成 4', exact: true })).toBeVisible();
  await select.selectOption('add');
  await expect(page.getByRole('dialog', { name: '新建待办' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 440 });
  await page.getByRole('textbox', { name: '待办内容' }).fill('模拟键盘缩小可视区');
  await expect(page.getByRole('textbox', { name: '待办内容' })).toBeInViewport();
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeInViewport();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '放弃修改' }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  for (const scenario of ['edit', 'delete', 'undo', 'components']) {
    await select.selectOption(scenario);
    if (scenario === 'edit') await expect(page.getByRole('dialog', { name: '编辑待办' })).toBeVisible();
    if (scenario === 'delete') await expect(page.getByRole('dialog', { name: '删除待办' })).toBeVisible();
    if (scenario === 'undo') await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeVisible();
    if (scenario === 'components') await expect(page.getByRole('button', { name: '禁用', exact: true })).toBeDisabled();
    if (scenario === 'edit' || scenario === 'delete') await page.keyboard.press('Escape');
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto('/?preview=1&scenario=normal');
  await page.getByRole('button', { name: '小屏 360 × 740' }).click();
  await expect(page.locator('.phone')).toHaveCSS('width', '360px');
  await page.getByRole('button', { name: '大屏 430 × 932' }).click();
  await expect(page.locator('.phone')).toHaveCSS('width', '430px');
});
