import type { WorldZone } from './types';

export type World25dHotspotKey = 'todo' | 'anniversary' | 'anniversarySign' | 'period';

export interface World25dHotspotBox {
  top: number;
  left: number;
  width: number;
  height: number;
  rotate: number;
  rotateX: number;
  rotateY: number;
  skewX: number;
  skewY: number;
}

export type World25dConfig = Record<World25dHotspotKey, World25dHotspotBox>;

export const WORLD_25D_HOTSPOT_LABELS: Record<World25dHotspotKey, string> = {
  todo: '书本封面',
  anniversary: '拱门拍立得',
  anniversarySign: '拱门倒计时牌',
  period: '植物三联翻牌',
};

/**
 * Default perspective-aligned coordinates inside the strict 9:16 island-base.webp stage.
 * Measured directly against public/assets/world-25d/island-base.webp (571x1024).
 */
export const DEFAULT_WORLD_25D_CONFIG: World25dConfig = {
  todo: {
    top: 45.0,
    left: 27.4,
    width: 13.6,
    height: 5.0,
    rotate: -21,
    rotateX: 44,
    rotateY: -6,
    skewX: 24,
    skewY: 0,
  },
  anniversary: {
    top: 33.2,
    left: 44.3,
    width: 12.2,
    height: 7.7,
    rotate: 0,
    rotateX: 0,
    rotateY: 0,
    skewX: 0,
    skewY: 0,
  },
  anniversarySign: {
    top: 33.9,
    left: 32.3,
    width: 5.6,
    height: 3.2,
    rotate: 2,
    rotateX: 0,
    rotateY: 10,
    skewX: 0,
    skewY: 3,
  },
  period: {
    top: 36.3,
    left: 69.2,
    width: 19.4,
    height: 6.2,
    rotate: 2,
    rotateX: 0,
    rotateY: -10,
    skewX: 0,
    skewY: 13,
  },
};

/** Camera zoom transform-origin (in 9:16 stage percentages) when pushing into each zone. */
export const WORLD_25D_ZOOM_ORIGINS: Record<WorldZone, { x: number; y: number }> = {
  todo: { x: 33, y: 48 },
  anniversary: { x: 50, y: 36 },
  period: { x: 76, y: 43 },
};

const CALIBRATION_STORAGE_KEY = 'cozy-days:world-25d-calibration:v2';

function isValidBox(value: unknown): value is World25dHotspotBox {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.top === 'number' &&
    typeof candidate.left === 'number' &&
    typeof candidate.width === 'number' &&
    typeof candidate.height === 'number' &&
    typeof candidate.rotate === 'number' &&
    typeof candidate.rotateX === 'number' &&
    typeof candidate.rotateY === 'number' &&
    typeof candidate.skewX === 'number' &&
    typeof candidate.skewY === 'number'
  );
}

export function loadWorld25dConfig(): World25dConfig {
  try {
    const raw = localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return cloneConfig(DEFAULT_WORLD_25D_CONFIG);
    const parsed = JSON.parse(raw) as Partial<Record<World25dHotspotKey, unknown>>;
    return {
      todo: isValidBox(parsed.todo) ? { ...parsed.todo } : { ...DEFAULT_WORLD_25D_CONFIG.todo },
      anniversary: isValidBox(parsed.anniversary)
        ? { ...parsed.anniversary }
        : { ...DEFAULT_WORLD_25D_CONFIG.anniversary },
      anniversarySign: isValidBox(parsed.anniversarySign)
        ? { ...parsed.anniversarySign }
        : { ...DEFAULT_WORLD_25D_CONFIG.anniversarySign },
      period: isValidBox(parsed.period) ? { ...parsed.period } : { ...DEFAULT_WORLD_25D_CONFIG.period },
    };
  } catch {
    return cloneConfig(DEFAULT_WORLD_25D_CONFIG);
  }
}

export function saveWorld25dConfig(config: World25dConfig): void {
  try {
    localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota / private mode failures in dev calibration.
  }
}

export function resetWorld25dConfig(): World25dConfig {
  try {
    localStorage.removeItem(CALIBRATION_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
  return cloneConfig(DEFAULT_WORLD_25D_CONFIG);
}

export function cloneConfig(config: World25dConfig): World25dConfig {
  return {
    todo: { ...config.todo },
    anniversary: { ...config.anniversary },
    anniversarySign: { ...config.anniversarySign },
    period: { ...config.period },
  };
}

export function world25dAssetUrl(filename: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}assets/world-25d/${filename}`;
}

export function buildHotspotTransform(box: World25dHotspotBox): string {
  return [
    'perspective(720px)',
    `rotateX(${box.rotateX}deg)`,
    `rotateY(${box.rotateY}deg)`,
    `rotate(${box.rotate}deg)`,
    `skew(${box.skewX}deg, ${box.skewY}deg)`,
  ].join(' ');
}
