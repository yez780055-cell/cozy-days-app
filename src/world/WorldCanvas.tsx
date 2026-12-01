import { Component, type ReactNode, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { FloatingIslandScene } from './FloatingIslandScene';
import type { ProjectedAnchors, WorldFocus, WorldSummary, WorldZone } from './types';

class CanvasErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function WorldCanvas({
  summary,
  focus,
  timeTheme,
  yawTargetRef,
  yawVelocityRef,
  isDraggingRef,
  onSelectZone,
  onAnchorFrame,
  onContextLost,
}: {
  summary: WorldSummary;
  focus: WorldFocus;
  timeTheme: 'morning' | 'afternoon' | 'evening';
  yawTargetRef: React.MutableRefObject<number>;
  yawVelocityRef: React.MutableRefObject<number>;
  isDraggingRef: React.MutableRefObject<boolean>;
  onSelectZone: (zone: WorldZone) => void;
  onAnchorFrame?: (anchors: ProjectedAnchors, currentYaw: number) => void;
  onContextLost: () => void;
}) {
  const [lost, setLost] = useState(false);
  const canvasEl = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = canvasEl.current;
    if (!el) return;
    const handleLost = (e: Event) => {
      e.preventDefault();
      setLost(true);
      onContextLost();
    };
    el.addEventListener('webglcontextlost', handleLost);
    return () => el.removeEventListener('webglcontextlost', handleLost);
  }, [onContextLost]);

  if (lost) return null;

  return (
    <CanvasErrorBoundary fallback={null}>
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ position: [0, 2.55, 5.95], fov: 38, near: 0.1, far: 40 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
        onCreated={({ gl }) => {
          canvasEl.current = gl.domElement;
        }}
        className="world-webgl-canvas"
      >
        <FloatingIslandScene
          summary={summary}
          focus={focus}
          timeTheme={timeTheme}
          yawTargetRef={yawTargetRef}
          yawVelocityRef={yawVelocityRef}
          isDraggingRef={isDraggingRef}
          onSelectZone={onSelectZone}
          onAnchorFrame={onAnchorFrame}
        />
      </Canvas>
    </CanvasErrorBoundary>
  );
}
