import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { prefersReducedMotion, resolveTimeTheme, useWorldPreferences } from './worldPreferences';
import type { WorldSummary, WorldZone } from './types';
import {
  buildHotspotTransform,
  DEFAULT_WORLD_25D_CONFIG,
  world25dAssetUrl,
} from './world25dConfig';
import './world.css';

const THEME_FALLBACK_BG: Record<string, string> = {
  blossom: 'linear-gradient(150deg, #f8d8df 0%, #f1b6c5 55%, #e796aa 100%)',
  sunrise: 'linear-gradient(150deg, #fbe2be 0%, #f4be89 55%, #e79d6c 100%)',
  meadow: 'linear-gradient(150deg, #dcebd1 0%, #b7d3a8 55%, #8fb482 100%)',
  sea: 'linear-gradient(150deg, #d7e8f2 0%, #a9cce0 55%, #82b0cb 100%)',
};

const config = DEFAULT_WORLD_25D_CONFIG;

function hotspotBoxStyle(box: (typeof config)[keyof typeof config]): CSSProperties {
  return {
    top: `${box.top}%`,
    left: `${box.left}%`,
    width: `${box.width}%`,
    height: `${box.height}%`,
    transform: buildHotspotTransform(box),
  };
}

export function World25dStage({
  summary,
  receded = false,
  onSelectZone,
}: {
  summary: WorldSummary;
  receded?: boolean;
  onSelectZone: (zone: WorldZone, originRect?: import('./types').WorldZoneOriginRect) => void;
}) {
  const prefs = useWorldPreferences();
  const timeTheme = resolveTimeTheme(prefs.lighting);
  const reducedMotion = prefersReducedMotion();

  // Subtle parallax tilt (±5.5deg max) driven by pointer drag/move or device orientation
  const [tilt, setTilt] = useState<{ rx: number; ry: number; tx: number; ty: number }>({
    rx: 0,
    ry: 0,
    tx: 0,
    ty: 0,
  });

  const viewportRef = useRef<HTMLDivElement>(null);
  const todoHotspotRef = useRef<HTMLDivElement>(null);
  const annHotspotRef = useRef<HTMLDivElement>(null);
  const periodHotspotRef = useRef<HTMLDivElement>(null);
  const pointerParallaxRef = useRef<{ active: boolean; startX: number; startY: number } | null>(null);

  // Reset subtle parallax tilt whenever island recedes behind an expanded card
  useEffect(() => {
    if (receded) {
      setTilt({ rx: 0, ry: 0, tx: 0, ty: 0 });
    }
  }, [receded]);

  // Gentle device orientation parallax on mobile
  useEffect(() => {
    if (reducedMotion || receded || typeof window === 'undefined') return;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null) return;
      const nx = Math.max(-1, Math.min(1, event.gamma / 28));
      const ny = Math.max(-1, Math.min(1, (event.beta - 42) / 28));
      setTilt({
        ry: nx * 4.5,
        rx: -ny * 3.5,
        tx: -nx * 8,
        ty: -ny * 6,
      });
    };
    window.addEventListener('deviceorientation', onOrientation, { passive: true });
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [reducedMotion, receded]);

  function measureZoneOrigin(zone: WorldZone) {
    const vp = viewportRef.current;
    const targetEl =
      zone === 'todo'
        ? todoHotspotRef.current
        : zone === 'anniversary'
          ? annHotspotRef.current
          : periodHotspotRef.current;
    if (!vp || !targetEl) return undefined;
    const vpRect = vp.getBoundingClientRect();
    const elRect = targetEl.getBoundingClientRect();
    if (vpRect.width <= 0 || vpRect.height <= 0) return undefined;
    const top = Math.max(0, elRect.top - vpRect.top);
    const left = Math.max(0, elRect.left - vpRect.left);
    const right = Math.max(0, vpRect.right - elRect.right);
    const bottom = Math.max(0, vpRect.bottom - elRect.bottom);
    const originX = elRect.left - vpRect.left + elRect.width / 2;
    const originY = elRect.top - vpRect.top + elRect.height / 2;
    return { top, right, bottom, left, originX, originY };
  }

  function triggerZoneNavigation(zone: WorldZone) {
    if (receded) return;
    setTilt({ rx: 0, ry: 0, tx: 0, ty: 0 });
    const originRect = measureZoneOrigin(zone);
    onSelectZone(zone, originRect);
  }

  function handleViewportPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (reducedMotion || receded) return;
    if ((e.target as HTMLElement).closest('button')) return;
    pointerParallaxRef.current = { active: true, startX: e.clientX, startY: e.clientY };
  }

  function handleViewportPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (reducedMotion || receded) return;
    const target = e.currentTarget;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    if (pointerParallaxRef.current?.active) {
      const dx = Math.max(-1, Math.min(1, (e.clientX - pointerParallaxRef.current.startX) / (rect.width * 0.42)));
      const dy = Math.max(-1, Math.min(1, (e.clientY - pointerParallaxRef.current.startY) / (rect.height * 0.35)));
      setTilt({ ry: dx * 5.5, rx: -dy * 4.5, tx: dx * 10, ty: dy * 8 });
      return;
    }

    if (e.pointerType === 'mouse') {
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      setTilt({ ry: nx * 3.8, rx: -ny * 3.2, tx: -nx * 7, ty: -ny * 6 });
    }
  }

  function handleViewportPointerUp() {
    if (pointerParallaxRef.current?.active) {
      pointerParallaxRef.current = null;
      setTilt({ rx: 0, ry: 0, tx: 0, ty: 0 });
    }
  }

  function handleViewportPointerLeave() {
    pointerParallaxRef.current = null;
    setTilt({ rx: 0, ry: 0, tx: 0, ty: 0 });
  }

  const cameraStyle = {
    '--parallax-rx': `${tilt.rx.toFixed(2)}deg`,
    '--parallax-ry': `${tilt.ry.toFixed(2)}deg`,
    '--parallax-tx': `${tilt.tx.toFixed(1)}px`,
    '--parallax-ty': `${tilt.ty.toFixed(1)}px`,
  } as CSSProperties;

  const featuredAnn = summary.anniversary.featured;
  const annCountdownText = featuredAnn
    ? featuredAnn.days === 0
      ? '今天'
      : `${featuredAnn.days}天`
    : '纪念日';

  const polaroidBgStyle: CSSProperties | undefined = featuredAnn
    ? featuredAnn.backgroundImage
      ? {
          backgroundImage: `url(${featuredAnn.backgroundImage})`,
          backgroundPosition: `${featuredAnn.backgroundX ?? 50}% ${featuredAnn.backgroundY ?? 50}%`,
        }
      : {
          backgroundImage: THEME_FALLBACK_BG[featuredAnn.theme] ?? THEME_FALLBACK_BG.sunrise,
        }
    : undefined;

  return (
    <div
      ref={viewportRef}
      className={`world25d-viewport world25d-viewport--${timeTheme}${receded ? ' is-receded' : ''}`}
      style={cameraStyle}
      onPointerDown={handleViewportPointerDown}
      onPointerMove={handleViewportPointerMove}
      onPointerUp={handleViewportPointerUp}
      onPointerCancel={handleViewportPointerUp}
      onPointerLeave={handleViewportPointerLeave}
    >
      {/* Strict 9:16 inner stage frame: image + perspective hotspots share exact coordinates on all phone aspect ratios */}
      <div className="world25d-camera-layer">
        <div className="world25d-parallax-layer">
          <div className="world25d-stage-frame">
            <div className="world25d-visual-float">
              <img
                src={world25dAssetUrl('island-base.webp')}
                alt="Cozy Days 浮空微缩生态岛"
                className="world25d-base-img"
                draggable={false}
                decoding="async"
              />

              {/* 1. Desk Linen Book Cover — Minimalist done/total */}
              <div
                ref={todoHotspotRef}
                className="world25d-hotspot world25d-hotspot--todo"
                style={hotspotBoxStyle(config.todo)}
                aria-hidden="true"
              >
                <span className="world25d-book-ratio">
                  {summary.todo.done}/{summary.todo.total}
                </span>
              </div>

              {/* 2. Anniversary Arch — Center Polaroid (Photo + Title) */}
              <div
                ref={annHotspotRef}
                className="world25d-hotspot world25d-hotspot--anniversary"
                style={hotspotBoxStyle(config.anniversary)}
                aria-hidden="true"
              >
                <div className={`world25d-polaroid-photo${featuredAnn ? ' has-entry' : ''}`} style={polaroidBgStyle}>
                  {!featuredAnn && <span className="world25d-polaroid-empty">+</span>}
                </div>
                <span className="world25d-polaroid-caption">
                  {featuredAnn ? featuredAnn.name : '纪念日'}
                </span>
              </div>

              {/* 2b. Anniversary Arch — Left Wooden Countdown Tag */}
              <div
                className="world25d-hotspot world25d-hotspot--anniversary-sign"
                style={hotspotBoxStyle(config.anniversarySign)}
                aria-hidden="true"
              >
                <span className="world25d-wood-tag">{annCountdownText}</span>
              </div>

              {/* 3. Period Botanical Flip Calendar — 3 White Cards */}
              <div
                ref={periodHotspotRef}
                className="world25d-hotspot world25d-hotspot--period"
                style={hotspotBoxStyle(config.period)}
                aria-hidden="true"
              >
                <span className="world25d-flip-slot world25d-flip-slot--0">{summary.period.flipCards[0]}</span>
                <span className="world25d-flip-slot world25d-flip-slot--1">{summary.period.flipCards[1]}</span>
                <span className="world25d-flip-slot world25d-flip-slot--2">{summary.period.flipCards[2]}</span>
              </div>
            </div>

            {/* Accessible tactile hit targets covering the 3 interactive diorama objects */}
            <button
              type="button"
              className="world25d-hit world25d-hit--todo"
              aria-label={`进入待办手账，今日已完成 ${summary.todo.done} / ${summary.todo.total}`}
              onClick={() => triggerZoneNavigation('todo')}
            />
            <button
              type="button"
              className="world25d-hit world25d-hit--anniversary"
              aria-label={
                featuredAnn
                  ? `进入纪念日拱门，${featuredAnn.name} ${annCountdownText}`
                  : '进入纪念日拱门'
              }
              onClick={() => triggerZoneNavigation('anniversary')}
            />
            <button
              type="button"
              className="world25d-hit world25d-hit--period"
              aria-label={`进入生理期植物翻牌，${summary.period.countdownText}`}
              onClick={() => triggerZoneNavigation('period')}
            />
          </div>
        </div>
      </div>

      {/* Subtle warm night atmospheric tint only when user explicitly selects evening mode */}
      {timeTheme === 'evening' && <div className="world25d-evening-veil" aria-hidden="true" />}
    </div>
  );
}
