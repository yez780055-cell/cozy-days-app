import type { Todo } from '../data/database';
import { nextImportantDate, type Anniversary } from '../features/anniversary/model';
import { cycleStats, dateStatus, type PeriodData } from '../features/period/model';
import type { WorldSummary } from './types';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function buildWorldSummary({
  todos,
  anniversaries,
  periodData,
  today,
  isPairedSpace,
}: {
  todos: Todo[];
  anniversaries: Anniversary[];
  periodData: PeriodData;
  today: string;
  isPairedSpace: boolean;
}): WorldSummary {
  const todayTasks = todos.filter(item => item.date === today);
  const done = todayTasks.filter(item => item.completed).length;
  const overdue = todos.filter(item => !item.completed && item.date < today).length;

  const upcoming = nextImportantDate(anniversaries, today);
  const secondary = anniversaries
    .filter(row => row.id !== upcoming?.row.id)
    .slice(0, 2)
    .map(row => ({
      id: row.id,
      name: row.name,
      theme: row.theme,
      backgroundImage: row.backgroundImage,
    }));

  const stats = cycleStats(periodData, today);
  const periodState = dateStatus(today, periodData, today);
  const periodTag =
    periodState === 'actual'
      ? '经期中'
      : periodState === 'fertile' || periodState === 'ovulation'
        ? '易孕期参考'
        : stats.latest
          ? '周期记录'
          : '点击记录';

  const countdownText =
    stats.remaining === undefined
      ? '点击记录周期'
      : stats.remaining === 0
        ? '预计今天开始'
        : stats.remaining > 0
          ? `距下次约 ${stats.remaining} 天`
          : `已过预测 ${-stats.remaining} 天`;

  // Populate the 3 hanging flip cards on the wooden branch:
  // - During active period: ['D', '0', '2']
  // - Otherwise with predicted next start: ['Dec', '1', '9']
  // - Fallback: today's month & day
  let flipCards: [string, string, string];
  if (periodState === 'actual' && stats.cycleDay !== undefined) {
    const dStr = String(Math.max(1, Math.min(99, stats.cycleDay))).padStart(2, '0');
    flipCards = ['D', dStr[0], dStr[1]];
  } else if (stats.next) {
    const mIdx = Math.max(0, Math.min(11, Number(stats.next.slice(5, 7)) - 1));
    const dStr = stats.next.slice(8, 10).padStart(2, '0');
    flipCards = [SHORT_MONTHS[mIdx], dStr[0], dStr[1]];
  } else if (stats.cycleDay !== undefined) {
    const dStr = String(Math.max(1, Math.min(99, stats.cycleDay))).padStart(2, '0');
    flipCards = ['D', dStr[0], dStr[1]];
  } else {
    const mIdx = Math.max(0, Math.min(11, Number(today.slice(5, 7)) - 1));
    const dStr = today.slice(8, 10).padStart(2, '0');
    flipCards = [SHORT_MONTHS[mIdx], dStr[0], dStr[1]];
  }

  return {
    today,
    isPairedSpace,
    todo: {
      total: todayTasks.length,
      done,
      overdue,
      topTasks: todayTasks.slice(0, 3).map(t => ({ id: t.id, text: t.text, completed: t.completed })),
    },
    anniversary: {
      count: anniversaries.length,
      featured: upcoming
        ? {
            id: upcoming.row.id,
            name: upcoming.row.name,
            days: upcoming.days,
            occurrence: upcoming.occurrence,
            theme: upcoming.row.theme,
            backgroundImage: upcoming.row.backgroundImage,
            backgroundX: upcoming.row.backgroundX,
            backgroundY: upcoming.row.backgroundY,
          }
        : undefined,
      secondary,
    },
    period: {
      hasData: Boolean(stats.latest),
      state: periodState,
      tag: periodTag,
      cycleDay: stats.cycleDay,
      cycleLength: stats.cycleLength,
      remaining: stats.remaining,
      nextDate: stats.next,
      flipCards,
      countdownText,
    },
  };
}
