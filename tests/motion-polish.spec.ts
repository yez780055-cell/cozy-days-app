import { test, expect } from '@playwright/test';
import { openTodos } from './task-actions';

for (const viewport of [
  { name: 'narrow', width: 320, height: 640 },
  { name: 'mobile', width: 360, height: 740 },
  { name: 'standard', width: 393, height: 852 },
  { name: 'wide', width: 1280, height: 800 },
]) {
  test(`bottom nav indicator alignment and zero overflow on ${viewport.name} (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: '应用模块' });
    const pill = nav.locator('.bottom-nav-pill');
    const tabs = ['首页', '待办', '生理期', '纪念日'];

    for (const label of tabs) {
      const btn = nav.getByRole('button', { name: label, exact: true });
      await btn.click();
      await expect(btn).toHaveAttribute('aria-current', 'page');
      await expect.poll(async () => {
        const [btnBox, pillBox] = await Promise.all([btn.boundingBox(), pill.boundingBox()]);
        if (!btnBox || !pillBox) return 999;
        return Math.abs((btnBox.x + btnBox.width / 2) - (pillBox.x + pillBox.width / 2));
      }).toBeLessThan(1.5);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`interactive motion states work cleanly in ${colorScheme} scheme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 393, height: 852 });
    await page.goto('/');

    // Home quick-add toggle & rotate
    const quickAddBtn = page.getByRole('button', { name: '快速记一条待办', exact: true });
    await quickAddBtn.click();
    await expect(quickAddBtn).toHaveAttribute('aria-expanded', 'true');
    const quickInput = page.getByRole('textbox', { name: '快速待办内容' });
    await quickInput.fill(`动效验收-${colorScheme}`);
    await page.getByRole('button', { name: '添加', exact: true }).click();
    await expect(quickAddBtn).toHaveAttribute('aria-expanded', 'false');

    // Home todo toggle & check
    const row = page.getByRole('button', { name: `标记完成：动效验收-${colorScheme}` });
    await row.click();
    await expect(page.getByRole('button', { name: `标记未完成：动效验收-${colorScheme}` })).toBeVisible();

    // Settings push & sub-section push/pop
    await page.getByRole('button', { name: '打开应用设置', exact: true }).click();
    await expect(page.getByRole('heading', { name: '设置' })).toBeVisible();
    await page.getByRole('button', { name: /外观与字体/ }).click();
    await expect(page.getByRole('heading', { name: '外观与字体' })).toBeVisible();
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '返回上一页', exact: true }).click();
    await expect(page.getByRole('navigation', { name: '应用模块' })).toBeVisible();

    // Period switch & month step
    await page.getByRole('navigation', { name: '应用模块' }).getByRole('button', { name: '生理期', exact: true }).click();
    await expect(page.getByRole('heading', { name: '生理期' })).toBeVisible();
    await page.getByRole('button', { name: '上个月', exact: true }).click();
    await page.getByRole('button', { name: '下个月', exact: true }).click();

    // Anniversary list <-> grid FLIP & modal quick open/close interruptibility
    await page.getByRole('navigation', { name: '应用模块' }).getByRole('button', { name: '纪念日', exact: true }).click();
    await page.getByRole('button', { name: '新增纪念日', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // Interrupt open animation immediately with Escape
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // Create two anniversaries and rapidly toggle list <-> grid to verify FLIP stability
    for (const title of ['纪念一', '纪念二']) {
      await page.getByRole('button', { name: '新增纪念日', exact: true }).click();
      const d = page.getByRole('dialog');
      await d.getByLabel('纪念日名称').fill(title);
      await d.getByRole('button', { name: '保存纪念日' }).click();
      await expect(d).toHaveCount(0);
    }
    const gridToggle = page.getByRole('button', { name: '网格视图', exact: true });
    await gridToggle.click();
    await gridToggle.click();
    await gridToggle.click();
    await expect(page.locator('.ann-list.ann-grid')).toBeVisible();
    await expect(page.getByTestId('anniversary-card')).toHaveCount(2);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test('long list scroll and rapid tab switching maintain smooth frame pacing', async ({ page }) => {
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
    const median = sorted[Math.floor(sorted.length / 2)];
    const severeJank = deltas.filter(d => d > 65).length;
    return { count: deltas.length, median, severeJank };
  });

  expect(metrics.count).toBeGreaterThanOrEqual(20);
  expect(metrics.median).toBeLessThan(35);
  expect(metrics.severeJank).toBeLessThanOrEqual(2);
});

test('prefers-reduced-motion collapses durations and preserves all interactions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await openTodos(page);

  const btnTransitionMs = await page.locator('.bottom-nav button').first().evaluate(el => parseFloat(getComputedStyle(el).transitionDuration) * 1000);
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

  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox', { name: '想做些什么？' }).fill('减动效验证');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: '编辑：减动效验证', exact: true })).toBeVisible();
});
