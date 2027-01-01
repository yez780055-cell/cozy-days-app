import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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
  fallback: Record<'--se-top' | '--se-right' | '--se-bottom' | '--se-left' | '--se-origin-x' | '--se-origin-y', string>;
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

export interface Journal {
  start(open: boolean, done: () => void): void;
  complete(): void;
  stop(): void;
}

export function WorldFocusShell({
  journal,
  summary,
  zone,
  originRect = null,
  onClosingStart,
  onBackHome,
  registerBackHandler,
  children,
}: {
  zone: WorldZone;
  summary?: WorldSummary;
  journal?: Journal;
  originRect?: WorldZoneOriginRect | null;
  onClosingStart?: () => void;
  onBackHome: () => void;
  registerBackHandler?: (handler: (() => void) | null) => void;
  children: ReactNode;
}) {
  const cfg = STAGE_CONFIGS[zone];
  const reducedMotion = prefersReducedMotion();
  const [phase, setPhase] = useState<ExpandPhase>(() => (reducedMotion ? 'open' : 'entering'));
  const closingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  // A stalled WebGL frame must never trap navigation.
  const runJournal = useCallback((open: boolean, done: () => void) => {
    if (!journal) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const finish = () => {
      if (timerRef.current === null) return;
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      done();
    };
    const skip = () => {
      try { journal.stop(); } finally { finish(); }
    };
    timerRef.current = window.setTimeout(skip, open ? 2300 : 2600);
    try { journal.start(open, finish); } catch { skip(); }
  }, [journal]);

  useLayoutEffect(() => {
    if (!journal || reducedMotion) return;
    runJournal(true, () => { if (!closingRef.current) setPhase('open'); });
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      journal.stop();
    };
  }, [journal, reducedMotion, runJournal]);

  useEffect(() => {
    if (reducedMotion) {
      setPhase('open');
      return;
    }
    if (journal) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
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
  }, [journal, reducedMotion]);

  const handleBack = useCallback(() => {
    if (closingRef.current) return;
    if (reducedMotion) {
      onClosingStart?.();
      onBackHome();
      return;
    }
    closingRef.current = true;
    if (journal) {
      setPhase('closing');
      runJournal(false, onBackHome);
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    onClosingStart?.();
    setPhase('closing');
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onBackHome();
    }, COLLAPSE_MS);
  }, [journal, runJournal, onBackHome, onClosingStart, reducedMotion]);

  // Register animated shared-element collapse handler for popstate / Esc / Android back
  useEffect(() => {
    registerBackHandler?.(handleBack);
    return () => registerBackHandler?.(null);
  }, [handleBack, registerBackHandler]);

  useAndroidBack('page', true, handleBack);

  if (journal) return (
    <section className={`island-journal island-journal--${phase}`} aria-label="日常手账">
      <button type="button" onClick={handleBack} disabled={phase === 'closing'}>‹ 返回小岛</button>
      {phase === 'open' && <>
        <header><strong>日常手账</strong>{summary && <span>今日已完成 {summary.todo.done} / {summary.todo.total}</span>}</header>
        {children}
      </>}
    </section>
  );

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
      className={`world-object-stage world-object-stage--${phase} ${cfg.stageClass} ${cfg.stageClass}--${phase}`}
      style={stageStyle}
    >
      {cfg.backdropFrameClass ? (
        <div className={cfg.backdropFrameClass} aria-hidden="true">
          {backdrop}
        </div>
      ) : (
        backdrop
      )}

      <div className={`${cfg.overlayClass}${phase === 'open' ? ' is-revealed' : ''}`}>
        {children}
      </div>
    </div>
  );
}
