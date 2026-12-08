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
