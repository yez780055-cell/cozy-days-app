import { openTodos, taskAction } from './task-actions';
import { openAnniversary } from './anniversary-actions';
import { openPeriodPlant } from './period-actions';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const catalog: { file: string; width: number; height: number }[] = JSON.parse(fs.readFileSync('src/assets/ready-catalog.json', 'utf8').replace(/^\uFEFF/, ''));

test('Pages production: assets and 2.5D interactions 393x852', async ({ page, request, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('./');
  await expect(page.locator('.preview-toolbar')).toHaveCount(0);
  for (const asset of catalog) {
    const response = await request.get(new URL(`assets/cozy_days/${asset.file}`, baseURL!).href);
    expect(response.ok(), asset.file).toBe(true);
    expect(response.headers()['content-type']).toMatch(/^image\//);
    const dimensions = await page.evaluate(async file => {
      const image = new Image();
      image.src = 'assets/cozy_days/' + file;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, asset.file);
    expect(dimensions, asset.file).toEqual([asset.width, asset.height]);
  }
  await openTodos(page);
  await expect(page.getByText('暂无未完成事项，点右下角随手记一条')).toBeVisible();
  await page.getByRole('button', { name: '今天 0', exact: true }).click();
  await expect(page.getByText('今日暂无待办')).toBeVisible();
  await page.getByRole('button', { name: '新增待办', exact: true }).click();
  await page.getByRole('textbox', { name: '待办内容' }).fill('阅读一本新书');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByTestId('todo-card')).toHaveCount(1);
  await page.reload();
  await openTodos(page);
  await expect(page.getByTestId('todo-card')).toHaveCount(1);
  await page.getByRole('button', { name: '编辑：阅读一本新书', exact: true }).click();
  await page.getByRole('textbox', { name: '待办内容' }).fill('晚上做十分钟拉伸');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await taskAction(page, '晚上做十分钟拉伸', 'complete');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.getByRole('button', { name: '编辑：晚上做十分钟拉伸', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '按日期筛选', exact: true }).click();
  await page.getByRole('button', { name: '选择日期', exact: true }).click();
  await page.getByRole('button', { name: '回到今天', exact: true }).click();
  await page.locator('img').evaluateAll(imgs => Promise.all(imgs.map(img => (img as HTMLImageElement).decode())));
  expect(await page.locator('img').evaluateAll(imgs => imgs.every(img => !img.src.startsWith('data:') && img.naturalWidth > 0))).toBe(true);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(393);
  const background = await page.locator('.phone').evaluate(el => getComputedStyle(el).backgroundImage);
  expect(background).toBe('none');
  await expect(page.getByRole('button', { name: '新增待办', exact: true })).toBeInViewport();
  await openPeriodPlant(page);
  await openAnniversary(page);
  await openTodos(page);
  await taskAction(page, '晚上做十分钟拉伸', 'delete');
  await expect(page.getByTestId('todo-card')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Pages static review route serves slim index, archive manifest, and build metadata', async ({ page, request, baseURL }) => {
  const reviewURL = new URL('review/', baseURL!).href;
  const pageErrors: string[] = [];
  page.on('request', req => {
    if (req.url().endsWith('/evidence/source.json')) pageErrors.push(req.url());
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  const response = await page.goto(reviewURL);
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole('heading', { name: '小饱日常 在线验收' })).toBeVisible();
  await expect(page.getByRole('link', { name: /打开当前开发版本/ })).toHaveAttribute('href', '../');
  const resources = [
    ['review.css', /^text\/css/],
    ['review.js', /javascript/],
    ['build-info.json', /application\/json/],
    ['archive-manifest.json', /application\/json/],
  ] as const;
  for (const [path, type] of resources) {
    const asset = await request.get(new URL(path, reviewURL).href);
    expect(asset.ok(), path).toBe(true);
    expect(asset.headers()['content-type'], path).toMatch(type);
  }
  const archive = await (await request.get(new URL('archive-manifest.json', reviewURL).href)).json();
  expect(archive.sourceCommit).toMatch(/^[a-f0-9]{40}$/);
  expect(archive.fileCount).toBe(187);
  expect(archive.archive.sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(archive.archive.url).toMatch(/^https:\/\/github\.com\/yez780055-cell\/cozy-days-app\/releases\/download\//);
  expect(archive.checksums.url).toMatch(/^https:\/\/github\.com\/yez780055-cell\/cozy-days-app\/releases\/download\//);
  await expect(page.locator('#archive-tar-sha')).toHaveText(archive.archive.sha256);
  await expect(page.locator('#archive-dirs li')).toHaveCount(9);
  // Default Pages builds must exclude bulky historical review media (P2-06).
  for (const excluded of ['evidence/videos/393x852.webm', 'evidence/screenshots/393x852.png', 'v021/index.html']) {
    if (!process.env.PAGES_URL) {
      expect(fs.existsSync(`dist-pages/review/${excluded}`), `dist-pages/review/${excluded}`).toBe(false);
    }
    const omitted = await request.get(new URL(excluded, reviewURL).href);
    if (omitted.ok()) {
      expect(omitted.headers()['content-type'] ?? '', excluded).not.toMatch(/^(?:video|image)\//);
    }
  }
  expect(pageErrors).toEqual([]);
});
