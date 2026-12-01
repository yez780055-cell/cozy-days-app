import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createFlipCardTexture } from '../textures';
import type { WorldPeriodSummary } from '../types';

/**
 * Handcrafted miniature botanical flip calendar inspired directly by the user's reference photo:
 * White ceramic planter + dark bark mound + natural wooden twig branch + 3 silver metal rings
 * + 3 hanging white flip cards + pink lily + yellow blossom + green climbing vine & red berries.
 */
export function BotanicalCalendarObject({
  position,
  period,
  focused,
  onSelect,
}: {
  position: [number, number, number];
  period: WorldPeriodSummary;
  focused: boolean;
  onSelect: () => void;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const cardsRef = useRef<THREE.Group>(null);
  const flowerRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const [c0, c1, c2] = period.flipCards;
  const tex0 = useMemo(() => createFlipCardTexture(c0, 'month'), [c0]);
  const tex1 = useMemo(() => createFlipCardTexture(c1, 'digit'), [c1]);
  const tex2 = useMemo(() => createFlipCardTexture(c2, 'digit'), [c2]);

  useEffect(() => () => tex0.dispose(), [tex0]);
  useEffect(() => () => tex1.dispose(), [tex1]);
  useEffect(() => () => tex2.dispose(), [tex2]);

  // Subtle physical flip animation when card values change
  const flipImpulse = useRef(0);
  useEffect(() => {
    flipImpulse.current = 0.42;
  }, [c0, c1, c2]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (flipImpulse.current > 0.001) {
      flipImpulse.current = THREE.MathUtils.damp(flipImpulse.current, 0, 5.5, delta);
    }
    if (cardsRef.current) {
      cardsRef.current.rotation.x = Math.sin(t * 1.6) * 0.045 + flipImpulse.current;
    }
    if (flowerRef.current) {
      flowerRef.current.rotation.z = Math.sin(t * 1.4 + 0.7) * 0.05;
    }
    if (rootRef.current) {
      const targetScale = focused ? 1.12 : hovered ? 1.07 : 1;
      rootRef.current.scale.setScalar(
        THREE.MathUtils.damp(rootRef.current.scale.x, targetScale, 8, delta),
      );
    }
  });

  // Blossom accent subtly responds to current cycle phase
  const lilyColor =
    period.state === 'actual'
      ? '#e86893'
      : period.state === 'fertile' || period.state === 'ovulation'
        ? '#f484b1'
        : '#f27aa8';

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, -0.34, 0]}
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
      {/* Glazed White Ceramic Planter Pot */}
      <mesh position={[0, 0.13, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.31, 0.22, 0.26, 24]} />
        <meshStandardMaterial color="#f5f3ee" roughness={0.28} metalness={0.05} />
      </mesh>
      {/* Ceramic Rim */}
      <mesh position={[0, 0.255, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.3, 0.022, 10, 24]} />
        <meshStandardMaterial color="#faf8f5" roughness={0.24} />
      </mesh>
      {/* Rich Soil Surface */}
      <mesh position={[0, 0.245, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.28, 20]} />
        <meshStandardMaterial color="#463529" roughness={0.95} />
      </mesh>

      {/* Textured Dark Bark Slab on Left of Pot (key silhouette from reference) */}
      <mesh position={[-0.14, 0.295, 0.05]} rotation={[0.12, 0.25, -0.14]} scale={[1.25, 0.45, 0.85]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.18, 1]} />
        <meshStandardMaterial color="#684833" roughness={0.94} />
      </mesh>

      {/* Natural Vertical Wooden Twig Stem on Right */}
      <mesh position={[0.16, 0.64, -0.02]} rotation={[0, 0, -0.04]} castShadow>
        <cylinderGeometry args={[0.026, 0.036, 0.82, 9]} />
        <meshStandardMaterial color="#583c2a" roughness={0.92} />
      </mesh>

      {/* Horizontal Branch Arm extending left */}
      <mesh position={[-0.16, 0.78, 0.01]} rotation={[0, 0, Math.PI / 2 + 0.06]} castShadow>
        <cylinderGeometry args={[0.022, 0.028, 0.72, 9]} />
        <meshStandardMaterial color="#5e402d" roughness={0.92} />
      </mesh>

      {/* Three Metal Rings & Hanging White Flip Cards */}
      <group ref={cardsRef} position={[-0.19, 0.77, 0.01]}>
        {[
          { x: -0.22, tex: tex0 },
          { x: 0, tex: tex1 },
          { x: 0.22, tex: tex2 },
        ].map((card, idx) => (
          <group key={idx} position={[card.x, 0, 0]}>
            {/* Silver Metal Ring */}
            <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
              <torusGeometry args={[0.044, 0.0085, 8, 18]} />
              <meshStandardMaterial color="#d8dde2" roughness={0.25} metalness={0.82} />
            </mesh>
            {/* Hanging White Flip Card */}
            <mesh position={[0, -0.145, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.175, 0.23, 0.016]} />
              <meshStandardMaterial color="#faf8f3" roughness={0.72} />
            </mesh>
            <mesh position={[0, -0.145, 0.0095]}>
              <planeGeometry args={[0.17, 0.224]} />
              <meshStandardMaterial map={card.tex} roughness={0.68} />
            </mesh>
            {/* Back face of card (for 360° island rotation!) */}
            <mesh position={[0, -0.145, -0.0095]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.17, 0.224]} />
              <meshStandardMaterial map={card.tex} roughness={0.68} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Pink Lily Flower at Branch Fork */}
      <group ref={flowerRef} position={[0.23, 0.73, 0.06]} rotation={[0.25, -0.2, 0.1]}>
        {[0, 1, 2, 3, 4].map(i => {
          const angle = (i * Math.PI * 2) / 5;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.078, Math.sin(angle) * 0.078, 0.01]}
              rotation={[0.25, 0, angle - Math.PI / 2]}
              scale={[0.62, 1.25, 0.35]}
              castShadow
            >
              <sphereGeometry args={[0.068, 10, 10]} />
              <meshStandardMaterial color={lilyColor} roughness={0.55} />
            </mesh>
          );
        })}
        {/* Flower center stamen */}
        <mesh position={[0, 0, 0.032]}>
          <sphereGeometry args={[0.028, 10, 10]} />
          <meshStandardMaterial color="#f5cf5b" roughness={0.45} />
        </mesh>
      </group>

      {/* Small Yellow Blossom below the Pink Lily */}
      <group position={[0.21, 0.54, 0.06]}>
        {[0, 1, 2, 3, 4, 5].map(i => {
          const angle = (i * Math.PI * 2) / 6;
          return (
            <mesh key={i} position={[Math.cos(angle) * 0.042, Math.sin(angle) * 0.042, 0]} castShadow>
              <sphereGeometry args={[0.028, 8, 8]} />
              <meshStandardMaterial color="#f2cf5c" roughness={0.6} />
            </mesh>
          );
        })}
        <mesh position={[0, 0, 0.015]}>
          <sphereGeometry args={[0.024, 8, 8]} />
          <meshStandardMaterial color="#c98d2b" roughness={0.6} />
        </mesh>
      </group>

      {/* Climbing Green Vine Leaves */}
      {[
        [0.14, 0.34, 0.08, 0.062],
        [0.19, 0.42, 0.07, 0.058],
        [0.11, 0.49, 0.05, 0.052],
        [0.12, 0.85, 0.03, 0.05],
        [0.06, 0.89, 0.02, 0.044],
      ].map(([lx, ly, lz, s], idx) => (
        <mesh key={idx} position={[lx, ly, lz]} scale={[1.15, 0.7, 0.55]} rotation={[0.2, idx * 0.7, 0.3]} castShadow>
          <dodecahedronGeometry args={[s, 0]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#5c9449' : '#73ab58'} roughness={0.78} />
        </mesh>
      ))}

      {/* Tiny Red Berry / Accent Petals at Stem Base (echoing reference) */}
      <mesh position={[0.14, 0.31, 0.13]} castShadow>
        <sphereGeometry args={[0.036, 10, 10]} />
        <meshStandardMaterial color="#d84d46" roughness={0.5} />
      </mesh>
      <mesh position={[0.24, 0.28, 0.11]} castShadow>
        <sphereGeometry args={[0.032, 10, 10]} />
        <meshStandardMaterial color="#e67e3e" roughness={0.5} />
      </mesh>
    </group>
  );
}
