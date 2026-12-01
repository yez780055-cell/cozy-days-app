import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createPolaroidTexture } from '../textures';
import type { WorldAnniversarySummary } from '../types';

export function AnniversaryArchObject({
  position,
  anniversary,
  focused,
  onSelect,
}: {
  position: [number, number, number];
  anniversary: WorldAnniversarySummary;
  focused: boolean;
  onSelect: () => void;
}) {
  const centerCardRef = useRef<THREE.Group>(null);
  const leftCardRef = useRef<THREE.Group>(null);
  const rightCardRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);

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

  useEffect(() => () => featuredTexture.dispose(), [featuredTexture]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const swayAmp = focused ? 0.025 : 0.055;
    if (centerCardRef.current) {
      centerCardRef.current.rotation.z = Math.sin(t * 1.35) * swayAmp;
      const targetScale = focused ? 1.12 : hovered ? 1.07 : 1;
      centerCardRef.current.scale.setScalar(
        THREE.MathUtils.damp(centerCardRef.current.scale.x, targetScale, 8, delta),
      );
    }
    if (leftCardRef.current) {
      leftCardRef.current.rotation.z = -0.09 + Math.sin(t * 1.15 + 1.1) * swayAmp;
    }
    if (rightCardRef.current) {
      rightCardRef.current.rotation.z = 0.08 + Math.sin(t * 1.25 + 2.3) * swayAmp;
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
        [-0.36, 0.02, 0.12],
        [0, 0.022, 0.16],
        [0.36, 0.02, 0.1],
        [-0.16, 0.018, -0.06],
        [0.2, 0.018, -0.08],
      ].map(([sx, sy, sz], i) => (
        <mesh key={i} position={[sx, sy, sz]} receiveShadow>
          <cylinderGeometry args={[0.11, 0.12, 0.032, 9]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#d8ccb8' : '#c9bca6'} roughness={0.92} />
        </mesh>
      ))}

      {/* Left & Right Wooden Arch Pillars */}
      <mesh position={[-0.74, 0.52, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.044, 0.054, 1.04, 10]} />
        <meshStandardMaterial color="#8f5d3c" roughness={0.82} />
      </mesh>
      <mesh position={[0.74, 0.52, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.044, 0.054, 1.04, 10]} />
        <meshStandardMaterial color="#8f5d3c" roughness={0.82} />
      </mesh>

      {/* Curved Top Wooden Arch Beam */}
      <mesh position={[0, 1.0, 0]} rotation={[0, 0, 0]} castShadow>
        <torusGeometry args={[0.74, 0.045, 10, 28, Math.PI]} />
        <meshStandardMaterial color="#9c6946" roughness={0.78} />
      </mesh>

      {/* Subtle climbing green vine accent on archway */}
      {[
        [-0.72, 0.34, 0.05],
        [-0.7, 0.62, 0.05],
        [-0.64, 0.92, 0.04],
        [0.72, 0.42, 0.05],
        [0.68, 0.82, 0.04],
      ].map(([vx, vy, vz], idx) => (
        <mesh key={idx} position={[vx, vy, vz]} castShadow>
          <dodecahedronGeometry args={[0.065, 0]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#6b9467' : '#7ea877'} roughness={0.85} />
        </mesh>
      ))}

      {/* Warm Twine String across the arch */}
      <mesh position={[0, 1.06, 0.04]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.008, 0.008, 1.44, 8]} />
        <meshStandardMaterial color="#d4b991" roughness={0.9} />
      </mesh>

      {/* Left Secondary Polaroid */}
      <group ref={leftCardRef} position={[-0.46, 1.04, 0.06]}>
        {/* Wooden clothespin */}
        <mesh position={[0, 0.01, 0.01]} castShadow>
          <boxGeometry args={[0.032, 0.08, 0.028]} />
          <meshStandardMaterial color="#cfa574" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.19, 0]} castShadow>
          <boxGeometry args={[0.26, 0.31, 0.016]} />
          <meshStandardMaterial color="#fffcf5" roughness={0.82} />
        </mesh>
        <mesh position={[0, -0.16, 0.01]}>
          <planeGeometry args={[0.21, 0.2]} />
          <meshStandardMaterial
            color={secondaryLeft?.theme === '生日' ? '#f7c59f' : '#e8c4cf'}
            roughness={0.75}
          />
        </mesh>
      </group>

      {/* Center Featured Polaroid (High-DPI real photo + title + countdown) */}
      <group ref={centerCardRef} position={[0, 1.05, 0.1]}>
        <mesh position={[0, 0.015, 0.015]} castShadow>
          <boxGeometry args={[0.042, 0.095, 0.034]} />
          <meshStandardMaterial color="#d4a772" roughness={0.72} />
        </mesh>
        <mesh position={[0, -0.27, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.5, 0.02]} />
          <meshStandardMaterial color="#fffdf8" roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.27, 0.012]}>
          <planeGeometry args={[0.41, 0.49]} />
          <meshStandardMaterial map={featuredTexture} roughness={0.72} />
        </mesh>
      </group>

      {/* Right Secondary Polaroid */}
      <group ref={rightCardRef} position={[0.46, 1.04, 0.06]}>
        <mesh position={[0, 0.01, 0.01]} castShadow>
          <boxGeometry args={[0.032, 0.08, 0.028]} />
          <meshStandardMaterial color="#cfa574" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.19, 0]} castShadow>
          <boxGeometry args={[0.26, 0.31, 0.016]} />
          <meshStandardMaterial color="#fffcf5" roughness={0.82} />
        </mesh>
        <mesh position={[0, -0.16, 0.01]}>
          <planeGeometry args={[0.21, 0.2]} />
          <meshStandardMaterial
            color={secondaryRight?.theme === '成长' ? '#bfd8c2' : '#d9cde3'}
            roughness={0.75}
          />
        </mesh>
      </group>
    </group>
  );
}
