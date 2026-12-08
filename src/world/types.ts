export type WorldZone = 'todo' | 'anniversary' | 'period';

export interface WorldZoneOriginRect {
  top: number;
  right: number;
  bottom: number;
  left: number;
  originX: number;
  originY: number;
}

export type WorldLightingMode = 'auto' | 'morning' | 'evening';

export interface WorldPreferences {
  lighting: WorldLightingMode;
}

export interface WorldTodoSummary {
  total: number;
  done: number;
  overdue: number;
  topTasks: { id?: number; text: string; completed: boolean }[];
}

export interface WorldAnniversarySummary {
  count: number;
  featured?: {
    id?: number;
    name: string;
    days: number;
    occurrence: string;
    theme: string;
    backgroundImage?: string;
    backgroundX?: number;
    backgroundY?: number;
  };
  secondary: {
    id?: number;
    name: string;
    theme: string;
    backgroundImage?: string;
  }[];
}

export interface WorldPeriodSummary {
  hasData: boolean;
  state: '' | 'actual' | 'predicted' | 'ovulation' | 'fertile';
  tag: string;
  cycleDay?: number;
  cycleLength: number;
  remaining?: number;
  nextDate?: string;
  /** Three flip-card slots matching the miniature branch calendar, e.g. ['Mar', '1', '9'] or ['D', '1', '4'] */
  flipCards: [string, string, string];
  countdownText: string;
}

export interface WorldSummary {
  today: string;
  isPairedSpace: boolean;
  todo: WorldTodoSummary;
  anniversary: WorldAnniversarySummary;
  period: WorldPeriodSummary;
}
