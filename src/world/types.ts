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
}

export interface WorldAnniversarySummary {
  featured?: {
    name: string;
    days: number;
    theme: string;
    backgroundImage?: string;
    backgroundX?: number;
    backgroundY?: number;
  };
}

export interface WorldPeriodSummary {
  /** Three flip-card slots matching the miniature branch calendar, e.g. ['Mar', '1', '9'] or ['D', '1', '4'] */
  flipCards: [string, string, string];
  countdownText: string;
  state?: 'actual' | 'predicted' | 'ovulation' | 'fertile' | '';
}

export interface WorldSummary {
  todo: WorldTodoSummary;
  anniversary: WorldAnniversarySummary;
  period: WorldPeriodSummary;
}
