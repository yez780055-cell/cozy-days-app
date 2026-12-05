import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createPolaroidTexture, createWoodTagTexture, getWoodTextures } from '../textures';
import type { WorldAnniversarySummary } from '../types';

export function AnniversaryArchObject({
  position,
  anniversary,
  focused,
  onSelect,
  onSelectSecondary,
}: {
  position: [number, number, number];
  anniversary: WorldAnniversarySummary;
  focused: boolean;
  onSelect: () => void;
  onSelectSecondary?: (id?: number) => void;
}) {
  const centerCardRef = useRef<THREE.Group>(null);
  const leftCardRef = useRef<THREE.Group>(null);
  const rightCardRef = useRef<THREE.Group>(null);
  const tagRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);

  const woodTex = useMemo(() => getWoodTextures(), []);

  // Continuous smooth wooden arch tube matching concept-b
  const archGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [
      new THREE.Vector3(-0.78, 0.0, 0),
      new THREE.Vector3(-0.78, 0.96, 0),
    ];
    for (let i = 1; i <= 15; i++) {
      const a = Math.PI - (i / 16) * Math.PI;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.78, 0.96 + Math.sin(a) * 0.72, 0));
    }
    pts.push(new THREE.Vector3(0.78, 0.96, 0));
    pts.push(new THREE.Vector3(0.78, 0.0, 0));
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 48, 0.052, 14, false);
  }, []);

  const bgUrl = anniversary.featured?.backgroundImage;
  useEffect(() => {
    if (!bgUrl) {
      setLoadedImg(null);
      return;
    }
    let alive = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (alive) setLoadedImg(img);
    };
    img.onerror = () => {
      if (alive) setLoadedImg(null);
    };
    img.src = bgUrl;
    return () => {
      alive = false;
    };
  }, [bgUrl]);

  const featuredTexture = useMemo(
    () => createPolaroidTexture(anniversary.featured, loadedImg),
    [
      anniversary.featured?.id,
      anniversary.featured?.name,
      anniversary.featured?.days,
      anniversary.featured?.theme,
      anniversary.featured?.backgroundX,
      anniversary.featured?.backgroundY,
      loadedImg,
    ],
  );

  const countdownLabel = anniversary.featured
    ? anniversary.featured.days === 0
      ? '今天'
      : `${anniversary.featured.days}天`
    : '纪念';

  const woodTagTexture = useMemo(() => createWoodTagTexture(countdownLabel), [countdownLabel]);

  useEffect(() => () => featuredTexture.dispose(), [featuredTexture]);
  useEffect(() => () => woodTagTexture.dispose(), [woodTagTexture]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const swayAmp = focused ? 0.02 : 0.045;
    if (centerCardRef.current) {
      centerCardRef.current.rotation.z = Math.sin(t * 1.3) * swayAmp;
      const targetScale = focused ? 1.08 : hovered ? 1.05 : 1;
      centerCardRef.current.scale.setScalar(
        THREE.MathUtils.damp(centerCardRef.current.scale.x, targetScale, 8, delta),
      );
    }
    if (leftCardRef.current) {
      leftCardRef.current.rotation.z = -0.14 + Math.sin(t * 1.15 + 1.1) * swayAmp;
    }
    if (rightCardRef.current) {
      rightCardRef.current.rotation.z = 0.13 + Math.sin(t * 1.25 + 2.3) * swayAmp;
    }
    if (tagRef.current) {
      tagRef.current.rotation.z = 0.06 + Math.sin(t * 1.45 + 0.4) * swayAmp * 1.1;
    }
  });

  const secondaryLeft = anniversary.secondary[0];
  const secondaryRight = anniversary.secondary[1];

  return (
    <group
      position={position}
      onClick={e => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={e => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = '';
      }}
    >
      {/* Cobblestone stepping stones under the archway */}
      {[
        [-0.36, 0.02, 0.1],
        [0, 0.024, 0.14],
        [0.36, 0.02, 0.08],
        [-0.18, 0.018, -0.1],
        [0.2, 0.018, -0.12],
      ].map(([sx, sy, sz], i) => (
        <mesh key={i} position={[sx, sy, sz]} scale={[1.15, 0.35, 0.92]} receiveShadow>
          <sphereGeometry args={[0.12, 12, 8]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#dcd0bc' : '#cec1ab'} roughness={0.92} />
        </mesh>
      ))}

      {/* Sculpted Continuous Wooden Arch Frame */}
      <mesh geometry={archGeo} castShadow receiveShadow>
        <meshStandardMaterial
          map={woodTex.map}
          bumpMap={woodTex.bumpMap}
          bumpScale={0.022}
          color="#a8744c"
          roughness={0.8}
        />
      </mesh>

      {/* Climbing Green Vine Leaves along the Arch */}
      {[
        [-0.78, 0.28, 0.05, 0.065],
        [-0.75, 0.56, 0.05, 0.06],
        [-0.69, 0.88, 0.04, 0.055],
        [0.78, 0.34, 0.05, 0.065],
        [0.74, 0.78, 0.04, 0.055],
        [0.58, 1.24, 0.04, 0.052],
      ].map(([vx, vy, vz, r], idx) => (
        <mesh key={idx} position={[vx, vy, vz]} scale={[1.2, 0.72, 0.62]} rotation={[0.2, idx * 0.8, 0.3]} castShadow>
          <sphereGeometry args={[r, 10, 8]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#68935d' : '#7ea96f'} roughness={0.85} />
        </mesh>
      ))}

      {/* Warm Twine String across the arch */}
      <mesh position={[0, 1.12, 0.045]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0085, 0.0085, 1.5, 8]} />
        <meshStandardMaterial color="#d8bd94" roughness={0.88} />
      </mesh>

      {/* Left Pillar Large Wooden Countdown Tag (e.g. `28天` / `今天`) */}
      <group ref={tagRef} position={[-0.74, 1.04, 0.08]}>
        <mesh position={[0, 0.04, 0]} castShadow>
          <torusGeometry args={[0.048, 0.007, 8, 16]} />
          <meshStandardMaterial color="#d8bd94" roughness={0.88} />
        </mesh>
        <mesh position={[0, -0.14, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.28, 0.25, 0.022]} />
          <meshStandardMaterial color="#e3c69e" roughness={0.78} />
        </mesh>
        <mesh position={[0, -0.14, 0.013]}>
          <planeGeometry args={[0.27, 0.24]} />
          <meshStandardMaterial map={woodTagTexture} roughness={0.74} />
        </mesh>
        <mesh position={[0, -0.14, -0.013]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.27, 0.24]} />
          <meshStandardMaterial map={woodTagTexture} roughness={0.74} />
        </mesh>
      </group>

      {/* Left Secondary Polaroid (partially tucked behind center card to hint multiple memories) */}
      <group
        ref={leftCardRef}
        position={[-0.38, 1.1, 0.03]}
        onClick={
          focused && secondaryLeft && onSelectSecondary
            ? e => {
                e.stopPropagation();
                onSelectSecondary(secondaryLeft.id);
              }
            : undefined
        }
      >
        <mesh position={[0, 0.01, 0.01]} castShadow>
          <boxGeometry args={[0.032, 0.08, 0.028]} />
          <meshStandardMaterial color="#cfa574" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.22, 0]} castShadow>
          <boxGeometry args={[0.3, 0.36, 0.016]} />
          <meshStandardMaterial color="#fffcf5" roughness={0.82} />
        </mesh>
        <mesh position={[0, -0.19, 0.01]}>
          <planeGeometry args={[0.24, 0.24]} />
          <meshStandardMaterial
            color={secondaryLeft?.theme === '生日' ? '#f7c59f' : '#e8c4cf'}
            roughness={0.75}
          />
        </mesh>
      </group>

      {/* Center Oversized Featured Polaroid (High-DPI real photo + clear name) */}
      <group ref={centerCardRef} position={[0, 1.13, 0.1]}>
        <mesh position={[0, 0.018, 0.016]} castShadow>
          <boxGeometry args={[0.048, 0.105, 0.036]} />
          <meshStandardMaterial color="#d4a772" roughness={0.72} />
        </mesh>
        <mesh position={[0, -0.34, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.56, 0.66, 0.022]} />
          <meshStandardMaterial color="#fffdf8" roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.34, 0.013]}>
          <planeGeometry args={[0.54, 0.64]} />
          <meshStandardMaterial map={featuredTexture} roughness={0.72} />
        </mesh>
        <mesh position={[0, -0.34, -0.013]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.54, 0.64]} />
          <meshStandardMaterial color="#f6eedc" roughness={0.85} />
        </mesh>
      </group>

      {/* Right Secondary Polaroid (peeking corner on the right) */}
      <group
        ref={rightCardRef}
        position={[0.38, 1.1, 0.03]}
        onClick={
          focused && secondaryRight && onSelectSecondary
            ? e => {
                e.stopPropagation();
                onSelectSecondary(secondaryRight.id);
              }
            : undefined
        }
      >
        <mesh position={[0, 0.01, 0.01]} castShadow>
          <boxGeometry args={[0.032, 0.08, 0.028]} />
          <meshStandardMaterial color="#cfa574" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.22, 0]} castShadow>
          <boxGeometry args={[0.3, 0.36, 0.016]} />
          <meshStandardMaterial color="#fffcf5" roughness={0.82} />
        </mesh>
        <mesh position={[0, -0.19, 0.01]}>
          <planeGeometry args={[0.24, 0.24]} />
          <meshStandardMaterial
            color={secondaryRight?.theme === '成长' ? '#bfd8c2' : '#d9cde3'}
            roughness={0.75}
          />
        </mesh>
      </group>
    </group>
  );
}
