import { expect, type Page } from '@playwright/test';
import { returnToIsland, todoEntrance } from './island-actions';

export async function openTodos(page: Page) {
  await returnToIsland(page);
  await todoEntrance(page).click();
  await expect(page.getByRole('region', { name: '待办页面' })).toBeVisible();
}

export async function taskAction(page: Page, text: string, action: 'complete'|'restore'|'delete') {
  await page.getByRole('button',{name:`更多操作：${text}`,exact:true}).click();
  const name=`${action==='delete'?'删除':action==='restore'?'恢复':'完成'}：${text}`;
  await page.getByRole('button',{name,exact:true}).click();
  await expect(page.getByRole('dialog',{name:'这件小事'})).not.toBeVisible();
  if (action === 'delete') {
    const confirm = page.getByRole('dialog', { name: '删除待办' });
    await confirm.getByRole('button', { name: '删除', exact: true }).click();
    await expect(confirm).toHaveCount(0);
  }
}

export async function showCompletedTodos(page: Page, count: number) {
  const section = page.getByRole('button', { name: `已完成 ${count}`, exact: true });
  await expect(section).toBeVisible();
  if (await section.getAttribute('aria-expanded') === 'false') await section.click();
  await expect(section).toHaveAttribute('aria-expanded', 'true');
}

export async function selectTodoDate(page: Page, date: string) {
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: '选择归属日期' }).click();
  const picker = dialog.getByRole('group', { name: '归属日期日历' });
  const [year, month] = (await picker.locator('.calendar-month-nav strong').innerText()).match(/\d+/g)!.map(Number);
  const distance = (Number(date.slice(0, 4)) - year) * 12 + Number(date.slice(5, 7)) - month;
  for (let i = 0; i < Math.abs(distance); i++) {
    await picker.getByRole('button', { name: distance < 0 ? '上个月' : '下个月' }).click();
  }
  await picker.getByRole('button', { name: date, exact: true }).click();
}

export async function selectTodoTime(page: Page, time: string) {
  const dialog = page.getByRole('dialog');
  const chip = dialog.getByRole('button', { name: '选择时间' });
  await chip.click();
  const preset = dialog.getByRole('button', { name: new RegExp(`^(上午|下午|晚上) ${time}$`) });
  if (await preset.count()) {
    await preset.click();
  } else {
    const [hour, minute] = time.split(':');
    for (const [column, value] of [['时', hour], ['分', minute]]) {
      const option = dialog.getByRole('listbox', { name: column, exact: true })
        .getByRole('option', { name: value, exact: true });
      if (await option.getAttribute('aria-selected') === 'true') continue;
      // Move only this wheel before tapping its visible option.
      await option.evaluate(element => {
        const wheel = element.parentElement!;
        const first = wheel.firstElementChild as HTMLElement;
        wheel.scrollTo({ top: (element as HTMLElement).offsetTop - first.offsetTop, behavior: 'instant' });
      });
      await option.click();
      await expect(option).toHaveAttribute('aria-selected', 'true');
    }
  }
  await expect(chip).toHaveText(time);
  await chip.click();
  await expect(chip).toHaveText(time);
}
