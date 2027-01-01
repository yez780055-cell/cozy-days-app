import type { WorldSummary } from '../world/types';

export interface IslandSignals {
  shoots: number;
  flowers: number;
  memory: 'quiet' | 'bud' | 'bloom';
  pearl: boolean;
}

// Only this bounded projection is handed to the renderer. No rows, IDs or dates.
export function islandSignals(
  summary: Pick<WorldSummary, 'todo' | 'anniversary' | 'period'>,
  allowPeriod = false,
): IslandSignals {
  const { total, done } = summary.todo;
  const shoots = Math.min(total, 8);
  const flowers = total > 0 && done > 0
    ? Math.min(shoots, Math.max(1, Math.floor(shoots * done / total)))
    : 0;
  const days = summary.anniversary.featured?.days;
  return {
    shoots,
    flowers,
    memory: days === 0 ? 'bloom' : days !== undefined && days > 0 && days <= 7 ? 'bud' : 'quiet',
    pearl: allowPeriod && summary.period.state === 'actual',
  };
}
