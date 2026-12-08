import { expect, type Locator, type Page } from '@playwright/test';
import { anniversaryEntrance, returnToIsland } from './island-actions';

export const anniversaryGallery = (page: Page) => page.getByRole('region', { name: '纪念日拱门画廊' });
export const addAnniversary = (page: Page) => anniversaryGallery(page).getByRole('button', { name: /^(?:新增纪念日|\+ 添加纪念日)$/ });
export const anniversaryCard = (page: Page, name: string) => anniversaryGallery(page).getByTestId('anniversary-card')
  .filter({ has: page.getByRole('heading', { name, exact: true, level: 2, includeHidden: true }) });

export async function openAnniversary(page: Page) {
  await returnToIsland(page);
  await anniversaryEntrance(page).click();
  await expect(anniversaryGallery(page)).toBeVisible();
}

export async function openAnniversaryDetails(page: Page, name: string) {
  const card = anniversaryCard(page, name);
  await expect(card).toBeAttached();
  if (!(await card.evaluate(element => element.classList.contains('ann-polaroid-slot--center')))) {
    const position = await anniversaryGallery(page).getByTestId('anniversary-card').evaluateAll(
      (cards, name) => cards.findIndex(card => card.querySelector('h2')?.textContent === name) + 1,
      name,
    );
    const tab = anniversaryGallery(page).getByRole('tab', { name: `第 ${position} 张：${name}`, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
  }
  if (!(await card.evaluate(element => element.classList.contains('is-flipped')))) await card.click();
  await expect(card).toHaveClass(/is-flipped/);
  return card;
}

export async function chooseDate(form: Locator, key: string) {
  await form.getByRole('button', { name: '选择日期', exact: true }).click();
  const picker = form.getByRole('region', { name: '选择日期' });
  await picker.getByRole('button', { name: '公历', exact: true }).click();
  const [year, month, day] = key.split('-').map(Number);
  for (const [label, value, index] of [['年', year, year - 1000], ['月', month, month - 1], ['日', day, day - 1]] as const) {
    await expect(picker.getByRole('button', { name: '确定', exact: true })).toBeEnabled();
    const wheel = picker.getByRole('listbox', { name: label, exact: true });
    await wheel.evaluate((element, index) => { element.scrollTop = index * 40; }, index);
    await expect(wheel).toHaveAttribute('aria-activedescendant', `ann-${label}-${value}`);
  }
  await picker.getByRole('button', { name: '确定', exact: true }).click();
}
