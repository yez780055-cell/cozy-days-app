import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useAndroidBack } from '../native/back';
import { prefersReducedMotion } from './worldPreferences';
import type { WorldZoneOriginRect } from './types';
import { world25dAssetUrl } from './world25dConfig';
import './world-workspaces.css';

const EXPAND_SETTLE_MS = 440;
const COLLAPSE_MS = 360;

type ExpandPhase = 'entering' | 'open' | 'closing';

export function TodoBookStage({
  originRect = null,
  onClosingStart,
  onBackHome,
  registerBackHandler,
  children,
}: {
  originRect?: WorldZoneOriginRect | null;
  onClosingStart?: () => void;
  onBackHome: () => void;
  registerBackHandler?: (handler: (() => void) | null) => void;
  children: ReactNode;
}) {
  const reducedMotion = prefersReducedMotion();
  const [phase, setPhase] = useState<ExpandPhase>(() => (reducedMotion ? 'open' : 'entering'));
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
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onBackHome();
    }, COLLAPSE_MS);
  }, [onBackHome, onClosingStart, reducedMotion]);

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
      : {
          '--se-top': '44%',
          '--se-right': '56%',
          '--se-bottom': '48%',
          '--se-left': '24%',
          '--se-origin-x': '34%',
          '--se-origin-y': '48%',
        }
  ) as CSSProperties;

  const contentVisible = phase === 'open';

  return (
    <div
      className={`todo-book-stage todo-book-stage--${phase}`}
      style={stageStyle}
    >
      <img
        src={world25dAssetUrl('todo-book.webp')}
        alt=""
        className="todo-book-backdrop"
        aria-hidden="true"
        draggable={false}
        decoding="async"
      />

      {/* Strictly bounded open paper safe area (zero overflow onto bottom leather/wood) */}
      <div className={`todo-book-paper${contentVisible ? ' is-revealed' : ''}`}>
        {children}
      </div>
    </div>
  );
}
