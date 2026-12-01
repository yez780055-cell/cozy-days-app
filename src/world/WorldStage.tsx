import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Flower2, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { LiteIslandScene } from './LiteIslandScene';
import { prefersReducedMotion, resolveTimeTheme, useWorldPreferences } from './worldPreferences';
import type { ProjectedAnchors, WorldFocus, WorldSummary, WorldZone } from './types';
import './world.css';

const WorldCanvas = lazy(() => import('./WorldCanvas'));

const DEFAULT_ANCHOR_POS: Record<WorldZone, { x: number; y: number }> = {
  anniversary: { x: 0.5, y: 0.27 },
  todo: { x: 0.25, y: 0.67 },
  period: { x: 0.75, y: 0.65 },
};

const ZONE_META: Record<WorldZone, { label: string; short: string; Icon: typeof BookOpen }> = {
  todo: { label: '书桌待办', short: '待办', Icon: BookOpen },
  anniversary: { label: '记忆拱门', short: '纪念日', Icon: ImageIcon },
  period: { label: '植物翻牌', short: '生理期', Icon: Flower2 },
};

export function WorldStage({
  summary,
  focus,
  onSelectZone,
  compact = false,
}: {
  summary: WorldSummary;
  focus: WorldFocus;
  onSelectZone: (zone: WorldZone) => void;
  compact?: boolean;
}) {
  const prefs = useWorldPreferences();
  const timeTheme = resolveTimeTheme(prefs.lighting);
  const [webglFailed, setWebglFailed] = useState(false);
  const [rotated, setRotated] = useState(false);
  const [mounted3D, setMounted3D] = useState(false);

  const yawTargetRef = useRef(0);
  const yawVelocityRef = useRef(0);
  const isDraggingRef = useRef(false);
  const pointerStartRef = useRef<{ x: number; lastX: number; moved: boolean } | null>(null);

  // Direct DOM refs for 60fps callout tracking without React re-renders
  const calloutRefs = useRef<Record<WorldZone, HTMLButtonElement | null>>({
    todo: null,
    anniversary: null,
    period: null,
  });

  const [shortViewport, setShortViewport] = useState(
    () => typeof window !== 'undefined' && window.innerHeight <= 540,
  );

  useEffect(() => {
    const onResize = () => setShortViewport(window.innerHeight <= 540);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const use3D =
    prefs.renderMode === '3d' &&
    !webglFailed &&
    !prefersReducedMotion() &&
    !(compact && shortViewport);

  // Defer WebGL mount by 1 micro-tick so the instant warm-paper startup surface commits immediately
  useEffect(() => {
    if (!use3D) {
      setMounted3D(false);
      return;
    }
    const id = window.requestAnimationFrame(() => setMounted3D(true));
    return () => window.cancelAnimationFrame(id);
  }, [use3D]);

  const handleAnchorFrame = useCallback(
    (anchors: ProjectedAnchors, currentYaw: number) => {
      if (focus !== 'overview') return;
      const isOffCenter = Math.abs(((currentYaw % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) > 0.25;
      setRotated(prev => (prev !== isOffCenter ? isOffCenter : prev));

      for (const zone of ['todo', 'anniversary', 'period'] as const) {
        const el = calloutRefs.current[zone];
        const a = anchors[zone];
        if (!el || !a) continue;
        // Clamp within safe mobile viewport margins so labels never clip off 360px screens
        const clampedX = Math.max(0.2, Math.min(0.8, a.x));
        const clampedY = Math.max(0.2, Math.min(0.79, a.y));
        const front = Math.max(0, Math.min(1, (a.frontScore + 0.35) / 1.35));
        const opacity = 0.62 + front * 0.38;
        const scale = 0.91 + front * 0.09;
        const zIndex = Math.round(10 + front * 20);

        el.style.left = `${(clampedX * 100).toFixed(2)}%`;
        el.style.top = `${(clampedY * 100).toFixed(2)}%`;
        el.style.opacity = opacity.toFixed(3);
        el.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        el.style.zIndex = String(zIndex);
      }
    },
    [focus],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (focus !== 'overview' || !use3D) return;
    // Don't hijack drags that start on buttons
    if ((e.target as HTMLElement).closest('button')) return;
    isDraggingRef.current = true;
    yawVelocityRef.current = 0;
    pointerStartRef.current = { x: e.clientX, lastX: e.clientX, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.lastX;
    if (Math.abs(e.clientX - pointerStartRef.current.x) > 6) {
      pointerStartRef.current.moved = true;
    }
    pointerStartRef.current.lastX = e.clientX;
    const deltaYaw = dx * 0.0085;
    yawTargetRef.current += deltaYaw;
    yawVelocityRef.current = deltaYaw;
  };

  const handlePointerEnd = () => {
    isDraggingRef.current = false;
    pointerStartRef.current = null;
  };

  const resetView = () => {
    yawTargetRef.current = 0;
    yawVelocityRef.current = 0;
    setRotated(false);
  };

  const todoRatio =
    summary.todo.total > 0 ? Math.min(100, Math.round((summary.todo.done / summary.todo.total) * 100)) : 0;

  return (
    <div
      className={`world-stage world-stage--${timeTheme}${compact ? ' world-stage--compact' : ''}${focus !== 'overview' ? ' world-stage--focused' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
    >
      {/* 2.5D Instant Base / Lite Fallback */}
      {(!use3D || !mounted3D) && (
        <LiteIslandScene
          summary={summary}
          timeTheme={timeTheme}
          interactive={focus === 'overview'}
          onSelectZone={onSelectZone}
        />
      )}

      {/* Lazy-Loaded 3D Floating Terrarium Island */}
      {use3D && mounted3D && (
        <Suspense
          fallback={
            <LiteIslandScene
              summary={summary}
              timeTheme={timeTheme}
              interactive={focus === 'overview'}
              onSelectZone={onSelectZone}
            />
          }
        >
          <WorldCanvas
            summary={summary}
            focus={focus}
            timeTheme={timeTheme}
            yawTargetRef={yawTargetRef}
            yawVelocityRef={yawVelocityRef}
            isDraggingRef={isDraggingRef}
            onSelectZone={onSelectZone}
            onAnchorFrame={handleAnchorFrame}
            onContextLost={() => setWebglFailed(true)}
          />
        </Suspense>
      )}

      {/* High-Readability Diegetic Warm-Paper Callouts (Overview Mode) */}
      {focus === 'overview' && (
        <div className="world-callouts" aria-label="微缩世界实时状态">
          {/* 1. Anniversary Arch Callout */}
          <button
            ref={el => {
              calloutRefs.current.anniversary = el;
            }}
            type="button"
            className="world-callout world-callout--anniversary"
            style={{
              left: `${DEFAULT_ANCHOR_POS.anniversary.x * 100}%`,
              top: `${DEFAULT_ANCHOR_POS.anniversary.y * 100}%`,
            }}
            aria-label={
              summary.anniversary.featured
                ? `打开纪念日：${summary.anniversary.featured.name}，${summary.anniversary.featured.days === 0 ? '今天' : `${summary.anniversary.featured.days}天后`}`
                : '打开纪念日，去记一个纪念日'
            }
            onClick={() => onSelectZone('anniversary')}
          >
            <span className="world-callout-eyebrow">
              <ImageIcon size={12} aria-hidden="true" />
              纪念日
            </span>
            {summary.anniversary.featured ? (
              <span className="world-callout-main">
                <strong>{summary.anniversary.featured.name}</strong>
                <em className="world-callout-badge world-callout-badge--ann">
                  {summary.anniversary.featured.days === 0 ? '今天' : `${summary.anniversary.featured.days}天`}
                </em>
              </span>
            ) : (
              <span className="world-callout-main">
                <strong>去挂一张照片</strong>
              </span>
            )}
          </button>

          {/* 2. Todo Book Callout */}
          <button
            ref={el => {
              calloutRefs.current.todo = el;
            }}
            type="button"
            className="world-callout world-callout--todo"
            style={{
              left: `${DEFAULT_ANCHOR_POS.todo.x * 100}%`,
              top: `${DEFAULT_ANCHOR_POS.todo.y * 100}%`,
            }}
            aria-label={`打开待办手账本：今日 ${summary.todo.done} / ${summary.todo.total}${summary.todo.overdue > 0 ? `，另有 ${summary.todo.overdue} 件过期` : ''}`}
            onClick={() => onSelectZone('todo')}
          >
            <span className="world-callout-eyebrow">
              <BookOpen size={12} aria-hidden="true" />
              今日待办
              {summary.todo.overdue > 0 && (
                <i className="world-callout-dot" title={`还有 ${summary.todo.overdue} 件过期待办`} />
              )}
            </span>
            <span className="world-callout-main">
              <strong>
                {summary.todo.total > 0 ? `${summary.todo.done} / ${summary.todo.total}` : '暂无待办'}
              </strong>
            </span>
            {summary.todo.total > 0 && (
              <span className="world-callout-track" aria-hidden="true">
                <i style={{ width: `${todoRatio}%` }} />
              </span>
            )}
          </button>

          {/* 3. Botanical Flip Calendar Callout */}
          <button
            ref={el => {
              calloutRefs.current.period = el;
            }}
            type="button"
            className="world-callout world-callout--period"
            style={{
              left: `${DEFAULT_ANCHOR_POS.period.x * 100}%`,
              top: `${DEFAULT_ANCHOR_POS.period.y * 100}%`,
            }}
            aria-label={`打开生理期翻牌日历：${summary.period.tag}，${summary.period.countdownText}`}
            onClick={() => onSelectZone('period')}
          >
            <span className="world-callout-eyebrow">
              <Flower2 size={12} aria-hidden="true" />
              {summary.period.hasData && summary.period.cycleDay !== undefined
                ? `周期第 ${summary.period.cycleDay} 天`
                : '生理期'}
            </span>
            <span className="world-callout-main">
              <strong>{summary.period.countdownText}</strong>
            </span>
          </button>
        </div>
      )}

      {/* Subtle Bottom Island Compass & Drag Hint (Overview Mode) */}
      {focus === 'overview' && (
        <div className="world-compass" aria-label="生态岛快捷定位">
          <div className="world-compass-pills">
            {(['todo', 'anniversary', 'period'] as const).map(zone => {
              const { label, Icon } = ZONE_META[zone];
              return (
                <button
                  key={zone}
                  type="button"
                  className="world-compass-pill"
                  onClick={() => onSelectZone(zone)}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
            {use3D && rotated && (
              <button
                type="button"
                className="world-compass-pill world-compass-pill--reset"
                aria-label="回正生态岛视角"
                onClick={resetView}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>回正</span>
              </button>
            )}
          </div>
          {use3D && (
            <p className="world-drag-hint">
              <Compass size={12} aria-hidden="true" />
              左右轻滑旋转生态岛 · 点击物件进入
            </p>
          )}
        </div>
      )}
    </div>
  );
}
