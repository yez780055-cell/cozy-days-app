import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AnniversaryArchObject } from './objects/AnniversaryArchObject';
import { BotanicalCalendarObject } from './objects/BotanicalCalendarObject';
import { TodoBookObject } from './objects/TodoBookObject';
import type { ProjectedAnchors, WorldFocus, WorldSummary, WorldZone } from './types';

const ANCHOR_LOCAL: Record<WorldZone, THREE.Vector3> = {
  todo: new THREE.Vector3(-1.05, 0.92, 0.65),
  anniversary: new THREE.Vector3(0, 1.56, -0.82),
  period: new THREE.Vector3(1.02, 1.18, 0.56),
};

const CAMERA_PRESETS: Record<
  WorldFocus,
  { pos: [number, number, number]; look: [number, number, number]; targetYaw?: number }
> = {
  overview: { pos: [0, 2.55, 5.95], look: [0, 0.25, 0] },
  todo: { pos: [-0.35, 1.65, 3.15], look: [-0.88, -0.15, 0.45], targetYaw: -0.28 },
  anniversary: { pos: [0, 1.68, 3.25], look: [0, 0.35, -0.78], targetYaw: 0 },
  period: { pos: [0.35, 1.62, 3.1], look: [0.85, 0.05, 0.35], targetYaw: 0.3 },
};

function FloatingCloud({
  basePos,
  scale,
  speed,
  color,
}: {
  basePos: [number, number, number];
  scale: number;
  speed: number;
  color: string;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(state => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime * speed;
    ref.current.position.x = basePos[0] + Math.sin(t) * 0.28;
    ref.current.position.y = basePos[1] + Math.cos(t * 1.3) * 0.06;
  });

  return (
    <group ref={ref} position={basePos} scale={scale}>
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.32, 14, 12]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
      <mesh position={[-0.26, -0.05, 0.04]}>
        <sphereGeometry args={[0.22, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
      <mesh position={[0.28, -0.04, -0.02]}>
        <sphereGeometry args={[0.24, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.95} />
      </mesh>
    </group>
  );
}

export function FloatingIslandScene({
  summary,
  focus,
  timeTheme,
  yawTargetRef,
  yawVelocityRef,
  isDraggingRef,
  onSelectZone,
  onAnchorFrame,
}: {
  summary: WorldSummary;
  focus: WorldFocus;
  timeTheme: 'morning' | 'afternoon' | 'evening';
  yawTargetRef: React.MutableRefObject<number>;
  yawVelocityRef: React.MutableRefObject<number>;
  isDraggingRef: React.MutableRefObject<boolean>;
  onSelectZone: (zone: WorldZone) => void;
  onAnchorFrame?: (anchors: ProjectedAnchors, currentYaw: number) => void;
}) {
  const islandRef = useRef<THREE.Group>(null);
  const currentLook = useRef(new THREE.Vector3(0, 0.25, 0));
  const currentYaw = useRef(0);
  const scratchVec = useRef(new THREE.Vector3());
  const { camera } = useThree();

  const evening = timeTheme === 'evening';
  const morning = timeTheme === 'morning';

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const preset = CAMERA_PRESETS[focus];

    // Update island yaw: drag + gentle inertia in overview, or smooth snap in focused mode
    if (focus === 'overview') {
      if (!isDraggingRef.current && Math.abs(yawVelocityRef.current) > 0.0002) {
        yawTargetRef.current += yawVelocityRef.current * dt * 60;
        yawVelocityRef.current *= Math.pow(0.9, dt * 60);
      }
      currentYaw.current = THREE.MathUtils.damp(currentYaw.current, yawTargetRef.current, 10, dt);
    } else if (preset.targetYaw !== undefined) {
      // Shortest angular distance to focused yaw
      const currentWrapped = ((currentYaw.current % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      currentYaw.current = currentWrapped;
      currentYaw.current = THREE.MathUtils.damp(currentYaw.current, preset.targetYaw, 6, dt);
    }

    if (islandRef.current) {
      islandRef.current.rotation.y = currentYaw.current;
      islandRef.current.position.y = -0.34 + Math.sin(t * 0.85) * (focus === 'overview' ? 0.045 : 0.015);
    }

    // Smooth camera position & lookAt damping
    camera.position.x = THREE.MathUtils.damp(camera.position.x, preset.pos[0], 6, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, preset.pos[1], 6, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, preset.pos[2], 6, dt);

    currentLook.current.x = THREE.MathUtils.damp(currentLook.current.x, preset.look[0], 6, dt);
    currentLook.current.y = THREE.MathUtils.damp(currentLook.current.y, preset.look[1], 6, dt);
    currentLook.current.z = THREE.MathUtils.damp(currentLook.current.z, preset.look[2], 6, dt);
    camera.lookAt(currentLook.current);

    // Project 3D anchor points to 2D viewport for crisp HTML warm-paper labels
    if (onAnchorFrame && islandRef.current) {
      islandRef.current.updateMatrixWorld();
      const anchors = {} as ProjectedAnchors;
      for (const zone of ['todo', 'anniversary', 'period'] as const) {
        const v = scratchVec.current.copy(ANCHOR_LOCAL[zone]).applyMatrix4(islandRef.current.matrixWorld);
        const worldZ = v.z;
        v.project(camera);
        anchors[zone] = {
          x: (v.x + 1) * 0.5,
          y: (-v.y + 1) * 0.5,
          depth: v.z,
          frontScore: THREE.MathUtils.clamp((worldZ + 1.2) / 2.2, -1, 1),
          visible: v.z < 1 && v.z > -1,
        };
      }
      onAnchorFrame(anchors, currentYaw.current);
    }
  });

  const skyAmbient = evening ? '#6d6b8e' : morning ? '#fff0dc' : '#fff6e8';
  const sunColor = evening ? '#ffd199' : morning ? '#ffddb0' : '#fff3db';
  const sunIntensity = evening ? 0.85 : morning ? 1.85 : 1.7;
  const cloudColor = evening ? '#c9bfd6' : '#fffaf2';

  return (
    <>
      <ambientLight intensity={evening ? 0.55 : 0.85} color={skyAmbient} />
      <hemisphereLight
        args={[evening ? '#8e8bb8' : '#fff9f0', evening ? '#46384d' : '#a88967', evening ? 0.55 : 0.75]}
      />
      <directionalLight
        position={morning ? [-4, 6.5, 4.5] : [4.2, 7, 4.8]}
        intensity={sunIntensity}
        color={sunColor}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={16}
        shadow-camera-left={-3.4}
        shadow-camera-right={3.4}
        shadow-camera-top={3.4}
        shadow-camera-bottom={-3.4}
        shadow-bias={-0.0005}
      />
      {/* Gentle warm fill from front-bottom */}
      <directionalLight position={[-3, 2, 5]} intensity={evening ? 0.35 : 0.45} color="#ffe3c4" />

      {/* Drifting Miniature Clouds */}
      <FloatingCloud basePos={[-2.5, 1.55, -2.4]} scale={0.95} speed={0.28} color={cloudColor} />
      <FloatingCloud basePos={[2.3, 1.85, -2.8]} scale={0.82} speed={0.22} color={cloudColor} />
      <FloatingCloud basePos={[1.9, -0.95, -1.7]} scale={0.62} speed={0.34} color={cloudColor} />

      {/* Floating Mossy Terrarium Island */}
      <group ref={islandRef} position={[0, -0.34, 0]}>
        {/* Tapered Terracotta / Earth Underside */}
        <mesh position={[0, -0.52, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1.98, 0.58, 1.05, 36]} />
          <meshStandardMaterial color="#b38562" roughness={0.92} />
        </mesh>
        {/* Sculpted Rock Facets under the island */}
        <mesh position={[-0.75, -0.68, 0.55]} rotation={[0.3, 0.5, 0.2]} scale={[0.9, 0.75, 0.85]}>
          <dodecahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial color="#9e7254" roughness={0.95} />
        </mesh>
        <mesh position={[0.82, -0.64, -0.38]} rotation={[0.2, 1.1, -0.2]} scale={[0.85, 0.8, 0.85]}>
          <dodecahedronGeometry args={[0.4, 0]} />
          <meshStandardMaterial color="#966a4e" roughness={0.95} />
        </mesh>
        <mesh position={[0.1, -1.06, 0.05]} rotation={[0.4, 0.2, 0.1]}>
          <dodecahedronGeometry args={[0.46, 0]} />
          <meshStandardMaterial color="#8d6247" roughness={0.95} />
        </mesh>

        {/* Warm Oak Rim Collar around the Island */}
        <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.08, 2.02, 0.16, 40]} />
          <meshStandardMaterial color="#9d6d48" roughness={0.82} />
        </mesh>

        {/* Lush Mossy Grass Plateau */}
        <mesh position={[0, 0.12, 0]} receiveShadow>
          <cylinderGeometry args={[2.04, 2.07, 0.14, 40]} />
          <meshStandardMaterial color="#8eb27a" roughness={0.9} />
        </mesh>
        {/* Subtle Elevated Garden Mound on Back & Right */}
        <mesh position={[0.1, 0.19, -0.45]} scale={[1.4, 0.22, 1.05]} receiveShadow>
          <sphereGeometry args={[0.95, 24, 12]} />
          <meshStandardMaterial color="#7da36b" roughness={0.92} />
        </mesh>

        {/* Winding Stone Stepping Path Connecting the 3 Zones */}
        {[
          [-0.45, 0.205, 0.52, 0.16],
          [-0.12, 0.205, 0.24, 0.14],
          [0.24, 0.205, 0.16, 0.15],
          [0.54, 0.205, 0.32, 0.13],
          [-0.25, 0.205, -0.15, 0.14],
          [0.18, 0.205, -0.24, 0.14],
        ].map(([px, py, pz, r], idx) => (
          <mesh key={idx} position={[px, py, pz]} receiveShadow>
            <cylinderGeometry args={[r, r * 1.08, 0.032, 10]} />
            <meshStandardMaterial color={idx % 2 === 0 ? '#e3d8c4' : '#d5c8b0'} roughness={0.92} />
          </mesh>
        ))}

        {/* Tiny Warm Garden Lantern near center path */}
        <group position={[0.02, 0.2, 0.72]}>
          <mesh position={[0, 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.022, 0.28, 8]} />
            <meshStandardMaterial color="#6e4b34" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.3, 0]}>
            <octahedronGeometry args={[0.055, 0]} />
            <meshStandardMaterial
              color="#fff1cc"
              emissive="#ffca73"
              emissiveIntensity={evening ? 1.4 : 0.35}
              roughness={0.3}
            />
          </mesh>
          {evening && <pointLight position={[0, 0.32, 0]} intensity={0.9} distance={2.5} color="#ffd58c" />}
        </group>

        {/* Small Decorative Moss Tufts & Pebbles around edges */}
        {[
          [-1.58, 0.24, -0.28, 0.16, '#6d945b'],
          [-1.42, 0.23, 1.05, 0.12, '#7da36b'],
          [1.56, 0.24, -0.35, 0.15, '#6b9158'],
          [1.42, 0.22, 1.08, 0.11, '#7ba267'],
          [0.95, 0.24, -1.42, 0.14, '#70985e'],
          [-0.95, 0.24, -1.42, 0.15, '#7ea46c'],
        ].map(([bx, by, bz, r, col], idx) => (
          <mesh key={idx} position={[bx as number, by as number, bz as number]} scale={[1.2, 0.75, 1.1]} castShadow>
            <dodecahedronGeometry args={[r as number, 0]} />
            <meshStandardMaterial color={col as string} roughness={0.88} />
          </mesh>
        ))}

        {/* ZONE 1 (Front-Left): Oak Study Nook & Todo Book */}
        <TodoBookObject
          position={[-0.98, 0.19, 0.56]}
          todo={summary.todo}
          isPairedSpace={summary.isPairedSpace}
          evening={evening}
          focused={focus === 'todo'}
          onSelect={() => onSelectZone('todo')}
        />

        {/* ZONE 2 (Back-Center Elevated): Memory Archway & Hanging Anniversary Polaroids */}
        <AnniversaryArchObject
          position={[0, 0.21, -0.84]}
          anniversary={summary.anniversary}
          focused={focus === 'anniversary'}
          onSelect={() => onSelectZone('anniversary')}
        />

        {/* ZONE 3 (Front-Right): Handcrafted Botanical Flip Calendar */}
        <BotanicalCalendarObject
          position={[0.98, 0.19, 0.52]}
          period={summary.period}
          focused={focus === 'period'}
          onSelect={() => onSelectZone('period')}
        />
      </group>
    </>
  );
}
