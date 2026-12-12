import { DESK_RETURN_MS, IslandContext } from './IslandContext';
import { useContext, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useAndroidBack } from '../native/back';
import { prefersReducedMotion } from './worldPreferences';
import type { WorldSummary, WorldZone, WorldZoneOriginRect } from './types';
import { world25dAssetUrl } from './world25dConfig';
import './world-workspaces.css';

const EXPAND_SETTLE_MS = 440;
const COLLAPSE_MS = 360;

type ExpandPhase = 'entering' | 'open' | 'closing';

interface StageConfig {
  asset: string;
  stageClass: string;
  backdropFrameClass?: string;
  backdropImgClass: string;
  overlayClass: string;
  fallback: Record<
    '--se-top' | '--se-right' | '--se-bottom' | '--se-left' | '--se-origin-x' | '--se-origin-y',
    string
  >;
}

const STAGE_CONFIGS: Record<WorldZone, StageConfig> = {
  todo: {
    asset: 'todo-book.webp',
    stageClass: 'todo-book-stage',
    backdropImgClass: 'todo-book-backdrop',
    overlayClass: 'todo-book-paper',
    fallback: {
      '--se-top': '44%',
      '--se-right': '56%',
      '--se-bottom': '48%',
      '--se-left': '24%',
      '--se-origin-x': '34%',
      '--se-origin-y': '48%',
    },
  },
  anniversary: {
    asset: 'anniversary-arch.webp',
    stageClass: 'ann-arch-stage',
    backdropFrameClass: 'world-stage-backdrop-frame ann-arch-backdrop-frame',
    backdropImgClass: 'world-stage-backdrop-img ann-arch-backdrop-img',
    overlayClass: 'world-stage-overlay ann-arch-overlay',
    fallback: {
      '--se-top': '22%',
      '--se-right': '30%',
      '--se-bottom': '62%',
      '--se-left': '30%',
      '--se-origin-x': '50%',
      '--se-origin-y': '32%',
    },
  },
  period: {
    asset: 'period-plant.webp',
    stageClass: 'period-plant-stage',
    backdropFrameClass: 'world-stage-backdrop-frame period-plant-backdrop-frame',
    backdropImgClass: 'world-stage-backdrop-img period-plant-backdrop-img',
    overlayClass: 'world-stage-overlay period-plant-overlay',
    fallback: {
      '--se-top': '52%',
      '--se-right': '14%',
      '--se-bottom': '26%',
      '--se-left': '56%',
      '--se-origin-x': '72%',
      '--se-origin-y': '64%',
    },
  },
};

export function WorldFocusShell({
  zone,
  originRect = null,
  onClosingStart,
  onBackHome,
  registerBackHandler,
  children,
}: {
  zone: WorldZone;
  summary: WorldSummary;
  originRect?: WorldZoneOriginRect | null;
  onClosingStart?: () => void;
  onBackHome: () => void;
  registerBackHandler?: (handler: (() => void) | null) => void;
  children: ReactNode;
}) {
  const island = useContext(IslandContext);
  const live = island?.ready;
  const approach = zone !== 'todo';
  const cfg = STAGE_CONFIGS[zone];
  const reducedMotion = prefersReducedMotion();
  const [phase, setPhase] = useState<ExpandPhase>(() => (reducedMotion ? 'open' : 'entering'));
  const revealed = phase === 'open' && (!live || island?.settled);
  const closingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      setPhase('open');
      return;
    }
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        if (closingRef.current) return;
        setPhase('open');
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
        }, EXPAND_SETTLE_MS);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [reducedMotion]);

  const handleBack = useCallback(() => {
    if (closingRef.current) return;
    if (reducedMotion) {
      onClosingStart?.();
      onBackHome();
      return;
    }
    closingRef.current = true;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    onClosingStart?.();
    setPhase('closing');
    timerRef.current = window.setTimeout(
      () => {
        timerRef.current = null;
        onBackHome();
      },
      live ? DESK_RETURN_MS : COLLAPSE_MS,
    );
  }, [live, onBackHome, onClosingStart, reducedMotion]);

  // Register animated shared-element collapse handler for popstate / Esc / Android back
  useEffect(() => {
    registerBackHandler?.(handleBack);
    return () => registerBackHandler?.(null);
  }, [handleBack, registerBackHandler]);

  useAndroidBack('page', true, handleBack);

  const stageStyle = (
    originRect
      ? {
          '--se-top': `${originRect.top.toFixed(1)}px`,
          '--se-right': `${originRect.right.toFixed(1)}px`,
          '--se-bottom': `${originRect.bottom.toFixed(1)}px`,
          '--se-left': `${originRect.left.toFixed(1)}px`,
          '--se-origin-x': `${originRect.originX.toFixed(1)}px`,
          '--se-origin-y': `${originRect.originY.toFixed(1)}px`,
        }
      : cfg.fallback
  ) as CSSProperties;

  const backdrop = (
    <img
      src={world25dAssetUrl(cfg.asset)}
      alt=""
      className={cfg.backdropImgClass}
      aria-hidden={cfg.backdropFrameClass ? undefined : true}
      draggable={false}
      decoding="async"
    />
  );

  return (
    <div
      className={`world-object-stage ${approach ? 'object-approach' : live ? 'live-island' : ''} world-object-stage--${phase} ${cfg.stageClass} ${cfg.stageClass}--${phase}`}
      style={stageStyle}
    >
      {island?.ready && (
        <button className="island-return" type="button" onClick={handleBack}>
          ‹ 回小岛
        </button>
      )}
      {live && !approach ? null : cfg.backdropFrameClass ? (
        <div className={`${cfg.backdropFrameClass}${revealed ? ' is-revealed' : ''}`} aria-hidden="true">
          {backdrop}
        </div>
      ) : (
        backdrop
      )}

      <div
        aria-hidden={live && !revealed ? true : undefined}
        className={`${cfg.overlayClass}${revealed ? ' is-revealed' : ''}`}
      >
        {children}
      </div>
    </div>
  );
}
