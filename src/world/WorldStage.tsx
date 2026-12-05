import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Flower2, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { LiteIslandScene } from './LiteIslandScene';
import { prefersReducedMotion, resolveTimeTheme, useWorldPreferences } from './worldPreferences';
import type { ProjectedAnchors, WorldFocus, WorldSummary, WorldZone } from './types';
import './world.css';

const WorldCanvas = lazy(() => import('./WorldCanvas'));

const ZONE_META: Record<WorldZone, { label: string; Icon: typeof BookOpen }> = {
  todo: { label: '书桌待办', Icon: BookOpen },
  anniversary: { label: '记忆拱门', Icon: ImageIcon },
  period: { label: '植物翻牌', Icon: Flower2 },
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
    (_anchors: ProjectedAnchors, currentYaw: number) => {
      if (focus !== 'overview') return;
      const isOffCenter = Math.abs(((currentYaw % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) > 0.25;
      setRotated(prev => (prev !== isOffCenter ? isOffCenter : prev));
    },
    [focus],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (focus !== 'overview' || !use3D) return;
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
