import type { Todo } from '../data/database';
import { nextImportantDate, type Anniversary } from '../features/anniversary/model';
import { cycleStats, dateStatus, type PeriodData } from '../features/period/model';
import type { WorldSummary } from './types';

const CN_MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'] as const;

export function buildWorldSummary({
  todos,
  anniversaries,
  periodData,
  today,
}: {
  todos: Todo[];
  anniversaries: Anniversary[];
  periodData: PeriodData;
  today: string;
}): WorldSummary {
  const todayTasks = todos.filter(item => !item.unscheduled && item.date === today);
  const done = todayTasks.filter(item => item.completed).length;

  const upcoming = nextImportantDate(anniversaries, today);
  const stats = cycleStats(periodData, today);
  const periodState = dateStatus(today, periodData, today);
  const countdownText =
    stats.remaining === undefined
      ? '点击记录周期'
      : stats.remaining === 0
        ? '预计今天开始'
        : stats.remaining > 0
          ? `距下次约 ${stats.remaining} 天`
          : `已过预测 ${-stats.remaining} 天`;

  // Populate the 3 hanging flip cards on the wooden branch:
  // - During active period: ['第', '2', '天']
  // - Otherwise with predicted next start: ['12月', '1', '9']
  // - Fallback: today's month & day
  let flipCards: [string, string, string];
  if (periodState === 'actual' && stats.cycleDay !== undefined) {
    const dayNum = Math.max(1, Math.min(99, stats.cycleDay));
    flipCards = ['第', String(dayNum), '天'];
  } else if (stats.next) {
    const mIdx = Math.max(0, Math.min(11, Number(stats.next.slice(5, 7)) - 1));
    const dStr = stats.next.slice(8, 10).padStart(2, '0');
    flipCards = [CN_MONTHS[mIdx], dStr[0], dStr[1]];
  } else {
    const mIdx = Math.max(0, Math.min(11, Number(today.slice(5, 7)) - 1));
    const dStr = today.slice(8, 10).padStart(2, '0');
    flipCards = [CN_MONTHS[mIdx], dStr[0], dStr[1]];
  }

  return {
    todo: {
      total: todayTasks.length,
      done,
    },
    anniversary: {
      featured: upcoming
        ? {
            name: upcoming.row.name,
            days: upcoming.days,
            theme: upcoming.row.theme,
            backgroundImage: upcoming.row.backgroundImage,
            backgroundX: upcoming.row.backgroundX,
            backgroundY: upcoming.row.backgroundY,
          }
        : undefined,
    },
    period: {
      flipCards,
      countdownText,
      state: periodState,
    },
  };
}
