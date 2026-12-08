import { expect, type Page } from '@playwright/test';

export const islandHome = (page: Page) => page.getByRole('region', { name: '首页', exact: true });
export const todoEntrance = (page: Page) => islandHome(page).getByRole('button', { name: /^进入待办手账，/ });
export const anniversaryEntrance = (page: Page) => islandHome(page).getByRole('button', { name: /^进入纪念日拱门(?:，|$)/ });
export const periodEntrance = (page: Page) => islandHome(page).getByRole('button', { name: /^进入生理期植物翻牌，/ });

export async function returnToIsland(page: Page) {
  if (!(await islandHome(page).isVisible())) await page.goBack();
  await expect(islandHome(page)).toBeVisible();
}
