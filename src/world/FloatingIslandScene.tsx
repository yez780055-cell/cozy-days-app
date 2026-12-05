import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AnniversaryArchObject } from './objects/AnniversaryArchObject';
import { BotanicalCalendarObject } from './objects/BotanicalCalendarObject';
import { TodoBookObject } from './objects/TodoBookObject';
import { getBarkTextures, getMossTextures, getTerracottaLayerTextures } from './textures';
import type { ProjectedAnchors, WorldFocus, WorldSummary, WorldZone } from './types';

const ANCHOR_LOCAL: Record<WorldZone, THREE.Vector3> = {
  todo: new THREE.Vector3(-1.02, 0.85, 0.62),
  anniversary: new THREE.Vector3(0, 1.5, -0.82),
  period: new THREE.Vector3(1.0, 1.15, 0.56),
};

const FOCUS_PRESETS: Record<
  WorldZone,
  { pos: [number, number, number]; look: [number, number, number]; targetYaw: number }
> = {
  todo: { pos: [-0.3, 1.48, 3.0], look: [-0.88, 0.04, 0.45], targetYaw: -0.26 },
  anniversary: { pos: [0, 1.48, 3.1], look: [0, 0.5, -0.78], targetYaw: 0 },
  period: { pos: [0.3, 1.48, 2.95], look: [0.88, 0.2, 0.36], targetYaw: 0.28 },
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
    ref.current.position.x = basePos[0] + Math.sin(t) * 0.26;
    ref.current.position.y = basePos[1] + Math.cos(t * 1.25) * 0.06;
  });

  return (
    <group ref={ref} position={basePos} scale={scale}>
      <mesh position={[0, 0.02, 0]}>
        <sphereGeometry args={[0.34, 18, 14]} />
        <meshStandardMaterial color={color} roughness={0.96} />
      </mesh>
      <mesh position={[-0.27, -0.05, 0.05]} scale={[1.1, 0.85, 0.9]}>
        <sphereGeometry args={[0.25, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.96} />
      </mesh>
      <mesh position={[0.29, -0.04, -0.02]} scale={[1.12, 0.88, 0.9]}>
        <sphereGeometry args={[0.26, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.96} />
      </mesh>
      <mesh position={[0.04, -0.08, 0.1]} scale={[1.35, 0.65, 0.85]}>
        <sphereGeometry args={[0.28, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.96} />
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
  const currentLook = useRef(new THREE.Vector3(0, 0.15, 0));
  const currentYaw = useRef(0);
  const scratchVec = useRef(new THREE.Vector3());
  const { camera, size } = useThree();

  const mossTex = useMemo(() => getMossTextures(), []);
  const barkTex = useMemo(() => getBarkTextures(), []);
  const earthTex = useMemo(() => getTerracottaLayerTextures(), []);

  // Lathe bowl geometry for smooth stratified terracotta underside
  const earthBowlGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -1.16),
      new THREE.Vector2(0.46, -1.12),
      new THREE.Vector2(0.95, -0.96),
      new THREE.Vector2(1.42, -0.68),
      new THREE.Vector2(1.78, -0.34),
      new THREE.Vector2(1.94, -0.02),
    ];
    return new THREE.LatheGeometry(pts, 48);
  }, []);

  // Organic trailing root tendrils under the bowl
  const rootGeos = useMemo(() => {
    const curves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.78, -0.82, 0.56),
        new THREE.Vector3(-0.84, -1.04, 0.6),
        new THREE.Vector3(-0.76, -1.24, 0.54),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.76, -0.8, 0.48),
        new THREE.Vector3(0.82, -1.02, 0.52),
        new THREE.Vector3(0.74, -1.2, 0.44),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.05, -1.08, -0.45),
        new THREE.Vector3(0.12, -1.25, -0.48),
        new THREE.Vector3(0.06, -1.38, -0.42),
      ]),
    ];
    return curves.map(c => new THREE.TubeGeometry(c, 12, 0.02, 7, false));
  }, []);

  const evening = timeTheme === 'evening';
  const morning = timeTheme === 'morning';

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // Aspect-aware overview framing so the full island fits inside narrow mobile viewports (360-430px) without side clipping
    const aspect = Math.max(0.38, size.width / Math.max(1, size.height));
    const fovRad = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov || 38);
    const desiredHalfWidth = 2.34;
    const overviewDist = Math.max(6.8, desiredHalfWidth / (Math.tan(fovRad / 2) * aspect));
    const overviewPos: [number, number, number] = [0, overviewDist * 0.42, overviewDist * 0.91];
    const overviewLook: [number, number, number] = [0, 0.14, 0];

    const targetPos = focus === 'overview' ? overviewPos : FOCUS_PRESETS[focus].pos;
    const targetLook = focus === 'overview' ? overviewLook : FOCUS_PRESETS[focus].look;

    if (focus === 'overview') {
      if (!isDraggingRef.current && Math.abs(yawVelocityRef.current) > 0.0002) {
        yawTargetRef.current += yawVelocityRef.current * dt * 60;
        yawVelocityRef.current *= Math.pow(0.9, dt * 60);
      }
      currentYaw.current = THREE.MathUtils.damp(currentYaw.current, yawTargetRef.current, 10, dt);
    } else {
      const targetYaw = FOCUS_PRESETS[focus].targetYaw;
      const currentWrapped = ((currentYaw.current % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      currentYaw.current = currentWrapped;
      currentYaw.current = THREE.MathUtils.damp(currentYaw.current, targetYaw, 6, dt);
    }

    if (islandRef.current) {
      islandRef.current.rotation.y = currentYaw.current;
      islandRef.current.position.y = -0.26 + Math.sin(t * 0.85) * (focus === 'overview' ? 0.042 : 0.014);
    }

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPos[0], 6, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetPos[1], 6, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetPos[2], 6, dt);

    currentLook.current.x = THREE.MathUtils.damp(currentLook.current.x, targetLook[0], 6, dt);
    currentLook.current.y = THREE.MathUtils.damp(currentLook.current.y, targetLook[1], 6, dt);
    currentLook.current.z = THREE.MathUtils.damp(currentLook.current.z, targetLook[2], 6, dt);
    camera.lookAt(currentLook.current);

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

  const skyAmbient = evening ? '#a8a2cc' : morning ? '#fff2df' : '#fff6e8';
  const sunColor = evening ? '#ffd8a8' : morning ? '#ffe0b5' : '#fff3db';
  const sunIntensity = evening ? 1.25 : morning ? 1.92 : 1.72;
  const cloudColor = evening ? '#dcd4eb' : '#fffaf2';

  return (
    <>
      <ambientLight intensity={evening ? 0.92 : 0.9} color={skyAmbient} />
      <hemisphereLight
        args={[evening ? '#bcb6e0' : '#fffaf1', evening ? '#665370' : '#b28f6a', evening ? 0.82 : 0.8]}
      />
      <directionalLight
        position={morning ? [-4.2, 6.8, 4.6] : [4.2, 7, 4.8]}
        intensity={sunIntensity}
        color={sunColor}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={16}
        shadow-camera-left={-3.2}
        shadow-camera-right={3.2}
        shadow-camera-top={3.2}
        shadow-camera-bottom={-3.2}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-2.8, 2.2, 5]} intensity={evening ? 0.35 : 0.48} color="#ffe5c6" />

      {/* Soft Fluffy Miniature Clouds */}
      <FloatingCloud basePos={[-2.4, 2.05, -2.6]} scale={0.92} speed={0.26} color={cloudColor} />
      <FloatingCloud basePos={[2.35, 2.25, -3.0]} scale={0.86} speed={0.21} color={cloudColor} />
      <FloatingCloud basePos={[-1.9, -1.35, -1.8]} scale={0.68} speed={0.3} color={cloudColor} />
      <FloatingCloud basePos={[2.0, -1.2, -1.9]} scale={0.72} speed={0.33} color={cloudColor} />

      {/* Sculpted Floating Mossy Terrarium Island */}
      <group ref={islandRef} position={[0, -0.26, 0]}>
        {/* Stratified Terracotta Bowl Underside */}
        <mesh geometry={earthBowlGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={earthTex.map}
            bumpMap={earthTex.bumpMap}
            bumpScale={0.035}
            roughness={0.92}
          />
        </mesh>

        {/* Trailing Miniature Roots */}
        {rootGeos.map((geo, idx) => (
          <mesh key={idx} geometry={geo} castShadow>
            <meshStandardMaterial color="#6e4b34" roughness={0.92} />
          </mesh>
        ))}

        {/* Underside Moss Patches */}
        {[
          [-0.86, -0.78, 0.54, 0.22],
          [0.84, -0.74, 0.44, 0.2],
          [0.05, -1.04, -0.4, 0.24],
        ].map(([mx, my, mz, r], idx) => (
          <mesh key={idx} position={[mx, my, mz]} scale={[1.35, 0.65, 1.15]} receiveShadow>
            <sphereGeometry args={[r, 14, 10]} />
            <meshStandardMaterial
              map={mossTex.map}
              bumpMap={mossTex.bumpMap}
              bumpScale={0.025}
              color="#7a9e5b"
              roughness={0.94}
            />
          </mesh>
        ))}

        {/* Bark Rim Skirt Collar around the Island */}
        <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[2.02, 1.94, 0.2, 48]} />
          <meshStandardMaterial
            map={barkTex.map}
            bumpMap={barkTex.bumpMap}
            bumpScale={0.045}
            color="#966a49"
            roughness={0.9}
          />
        </mesh>

        {/* Lush Mossy Grass Plateau */}
        <mesh position={[0, 0.13, 0]} receiveShadow>
          <cylinderGeometry args={[1.98, 2.02, 0.13, 48]} />
          <meshStandardMaterial
            map={mossTex.map}
            bumpMap={mossTex.bumpMap}
            bumpScale={0.028}
            color="#9bc07a"
            roughness={0.92}
          />
        </mesh>

        {/* Soft Beveled Grass Top Edge Ring */}
        <mesh position={[0, 0.165, 0]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
          <torusGeometry args={[1.95, 0.068, 12, 48]} />
          <meshStandardMaterial
            map={mossTex.map}
            bumpMap={mossTex.bumpMap}
            bumpScale={0.025}
            color="#98bd76"
            roughness={0.92}
          />
        </mesh>

        {/* Elevated Warm Dirt Pathway & Subtle Garden Mounds */}
        <mesh position={[-0.92, 0.195, 0.56]} scale={[1.15, 0.12, 0.95]} receiveShadow>
          <cylinderGeometry args={[0.68, 0.74, 0.2, 28]} />
          <meshStandardMaterial
            map={mossTex.map}
            bumpMap={mossTex.bumpMap}
            bumpScale={0.022}
            color="#88ae69"
            roughness={0.92}
          />
        </mesh>
        <mesh position={[0.96, 0.195, 0.52]} scale={[1.1, 0.12, 0.92]} receiveShadow>
          <cylinderGeometry args={[0.66, 0.72, 0.2, 28]} />
          <meshStandardMaterial
            map={mossTex.map}
            bumpMap={mossTex.bumpMap}
            bumpScale={0.022}
            color="#86ac66"
            roughness={0.92}
          />
        </mesh>
        <mesh position={[0.04, 0.2, -0.58]} scale={[1.35, 0.22, 0.95]} receiveShadow>
          <sphereGeometry args={[0.88, 24, 12]} />
          <meshStandardMaterial
            map={mossTex.map}
            bumpMap={mossTex.bumpMap}
            bumpScale={0.024}
            color="#84aa65"
            roughness={0.92}
          />
        </mesh>

        {/* Smooth Rounded Cobblestone Stepping Path Connecting Zones to the Arch */}
        {[
          [-0.36, 0.205, 0.54, 0.13, 0.09],
          [-0.08, 0.205, 0.34, 0.12, 0.09],
          [0.22, 0.205, 0.24, 0.13, 0.09],
          [0.48, 0.205, 0.38, 0.11, 0.08],
          [-0.16, 0.21, -0.02, 0.13, 0.1],
          [0.14, 0.21, -0.14, 0.13, 0.09],
          [-0.12, 0.215, -0.34, 0.14, 0.1],
          [0.18, 0.215, -0.44, 0.13, 0.09],
        ].map(([px, py, pz, rx, rz], idx) => (
          <mesh
            key={idx}
            position={[px, py, pz]}
            scale={[rx / 0.12, 0.32, rz / 0.12]}
            rotation={[0, idx * 0.65, 0]}
            receiveShadow
          >
            <sphereGeometry args={[0.12, 12, 8]} />
            <meshStandardMaterial color={idx % 2 === 0 ? '#e6dbc7' : '#d8cbb4'} roughness={0.92} />
          </mesh>
        ))}

        {/* Soft Organic Moss Tufts & Smooth Garden Pebbles around edges */}
        {[
          [-1.56, 0.22, -0.24, 0.13, '#6d9654'],
          [-1.4, 0.21, 1.04, 0.11, '#7ca562'],
          [1.56, 0.22, -0.32, 0.13, '#6d9654'],
          [1.38, 0.21, 1.06, 0.1, '#79a160'],
          [0.92, 0.22, -1.42, 0.13, '#719a57'],
          [-0.92, 0.22, -1.42, 0.13, '#7ca562'],
        ].map(([bx, by, bz, r, col], idx) => (
          <mesh key={idx} position={[bx as number, by as number, bz as number]} scale={[1.25, 0.65, 1.1]} castShadow>
            <sphereGeometry args={[r as number, 12, 10]} />
            <meshStandardMaterial color={col as string} roughness={0.9} />
          </mesh>
        ))}

        {/* ZONE 1 (Front-Left): Oak Study Nook & Todo Book */}
        <TodoBookObject
          position={[-0.94, 0.2, 0.56]}
          todo={summary.todo}
          isPairedSpace={summary.isPairedSpace}
          evening={evening}
          focused={focus === 'todo'}
          onSelect={() => onSelectZone('todo')}
        />

        {/* ZONE 2 (Back-Center Elevated): Memory Archway & Hanging Anniversary Polaroids */}
        <AnniversaryArchObject
          position={[0, 0.22, -0.82]}
          anniversary={summary.anniversary}
          focused={focus === 'anniversary'}
          onSelect={() => onSelectZone('anniversary')}
        />

        {/* ZONE 3 (Front-Right): Handcrafted Botanical Flip Calendar */}
        <BotanicalCalendarObject
          position={[0.96, 0.2, 0.52]}
          period={summary.period}
          focused={focus === 'period'}
          onSelect={() => onSelectZone('period')}
        />
      </group>
    </>
  );
}
