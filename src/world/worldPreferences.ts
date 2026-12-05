import { useSyncExternalStore } from 'react';
import type { WorldLightingMode, WorldPreferences, WorldRenderMode } from './types';

const PREFS_KEY = 'cozy-days:world-prefs:v1';
const listeners = new Set<() => void>();

const DEFAULT_PREFS: WorldPreferences = {
  lighting: 'morning',
  renderMode: '3d',
};

let cached: WorldPreferences | null = null;

function readPrefs(): WorldPreferences {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      cached = DEFAULT_PREFS;
      return cached;
    }
    const parsed = JSON.parse(raw) as Partial<WorldPreferences>;
    const lighting: WorldLightingMode =
      parsed.lighting === 'morning' || parsed.lighting === 'evening' || parsed.lighting === 'auto'
        ? parsed.lighting
        : 'morning';
    const renderMode: WorldRenderMode =
      parsed.renderMode === 'lite' || parsed.renderMode === '3d' ? parsed.renderMode : '3d';
    cached = { lighting, renderMode };
    return cached;
  } catch {
    cached = DEFAULT_PREFS;
    return cached;
  }
}

export function getWorldPreferences(): WorldPreferences {
  return readPrefs();
}

export function updateWorldPreferences(patch: Partial<WorldPreferences>) {
  const next: WorldPreferences = { ...readPrefs(), ...patch };
  cached = next;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Keep in-memory preference for current session.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWorldPreferences(): WorldPreferences {
  return useSyncExternalStore(subscribe, readPrefs, () => DEFAULT_PREFS);
}

export function resolveTimeTheme(mode: WorldLightingMode): 'morning' | 'afternoon' | 'evening' {
  if (mode === 'morning') return 'morning';
  if (mode === 'evening') return 'evening';
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 18) return 'afternoon';
  return 'evening';
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
