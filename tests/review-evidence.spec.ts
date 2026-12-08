import { test, expect } from '@playwright/test';

for (const viewport of [
  { width: 393, height: 852 },
  { width: 1280, height: 800 },
]) {
  test(`/review/ static shell renders archive manifest and relative links (${viewport.width}x${viewport.height})`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.setViewportSize(viewport);
    await page.goto('/review/index.html');

    await expect(page.getByRole('heading', { name: /小饱日常/ })).toBeVisible();
    const backApp = page.getByRole('link', { name: /打开当前开发版本/ });
    await expect(backApp).toHaveAttribute('href', '../');

    await expect(page.locator('#archive-tar-sha')).toHaveText(/^[0-9a-f]{64}$/);
    await expect(page.locator('#archive-release-link')).toHaveAttribute('href', /github\.com\/.*releases\/tag\//);
    await expect(page.locator('#archive-tar-link')).toHaveAttribute('href', /\.tar\.gz$/);
    await expect(page.locator('#archive-sums-link')).toHaveAttribute('href', /SHA256SUMS/);
    await expect(page.locator('#archive-dirs li')).not.toHaveCount(0);

    await expect(page.locator('#screens-section')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(pageErrors).toEqual([]);
  });
}
