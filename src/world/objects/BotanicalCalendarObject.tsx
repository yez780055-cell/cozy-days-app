import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createFlipCardTexture, getBarkTextures } from '../textures';
import type { WorldPeriodSummary } from '../types';

/**
 * Handcrafted miniature botanical flip calendar matching the user's ceramic-branch reference:
 * Smooth glazed white ceramic planter + bark mound + organic curved twig fork + 3 silver rings
 * + 3 hanging white flip cards + sculpted pink lily + yellow blossom + green leaves & red berries.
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

  const barkTex = useMemo(() => getBarkTextures(), []);

  // Smooth rounded glazed ceramic pot profile
  const potGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.21, 0.0),
      new THREE.Vector2(0.26, 0.06),
      new THREE.Vector2(0.31, 0.2),
      new THREE.Vector2(0.33, 0.27),
      new THREE.Vector2(0.3, 0.285),
      new THREE.Vector2(0.285, 0.255),
    ];
    return new THREE.LatheGeometry(pts, 36);
  }, []);

  // Natural curved wooden stem + fork branch
  const { mainBranchGeo, armBranchGeo } = useMemo(() => {
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.15, 0.22, -0.02),
      new THREE.Vector3(0.18, 0.48, -0.01),
      new THREE.Vector3(0.15, 0.74, -0.01),
      new THREE.Vector3(0.18, 1.06, -0.03),
    ]);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.17, 0.76, 0.0),
      new THREE.Vector3(-0.04, 0.81, 0.01),
      new THREE.Vector3(-0.3, 0.82, 0.01),
      new THREE.Vector3(-0.54, 0.78, 0.01),
    ]);
    return {
      mainBranchGeo: new THREE.TubeGeometry(mainCurve, 20, 0.028, 10, false),
      armBranchGeo: new THREE.TubeGeometry(armCurve, 20, 0.023, 10, false),
    };
  }, []);

  const [c0, c1, c2] = period.flipCards;
  const tex0 = useMemo(() => createFlipCardTexture(c0, 'month'), [c0]);
  const tex1 = useMemo(() => createFlipCardTexture(c1, 'digit'), [c1]);
  const tex2 = useMemo(() => createFlipCardTexture(c2, 'digit'), [c2]);

  useEffect(() => () => tex0.dispose(), [tex0]);
  useEffect(() => () => tex1.dispose(), [tex1]);
  useEffect(() => () => tex2.dispose(), [tex2]);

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
      cardsRef.current.rotation.x = Math.sin(t * 1.6) * 0.04 + flipImpulse.current;
    }
    if (flowerRef.current) {
      flowerRef.current.rotation.z = Math.sin(t * 1.4 + 0.7) * 0.05;
    }
    if (rootRef.current) {
      const targetScale = focused ? 1.09 : hovered ? 1.06 : 1;
      rootRef.current.scale.setScalar(
        THREE.MathUtils.damp(rootRef.current.scale.x, targetScale, 8, delta),
      );
    }
  });

  const lilyColor =
    period.state === 'actual'
      ? '#e66590'
      : period.state === 'fertile' || period.state === 'ovulation'
        ? '#f486b3'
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
      <mesh geometry={potGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#f6f4ef" roughness={0.26} metalness={0.04} />
      </mesh>
      {/* Rich Soil Surface */}
      <mesh position={[0, 0.248, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.285, 24]} />
        <meshStandardMaterial color="#463529" roughness={0.95} />
      </mesh>

      {/* Layered Natural Dark Bark Slabs on Left of Pot (reference silhouette) */}
      <mesh position={[-0.15, 0.285, 0.03]} rotation={[0.08, 0.32, -0.18]} scale={[1.25, 0.34, 0.85]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.16, 1]} />
        <meshStandardMaterial
          map={barkTex.map}
          bumpMap={barkTex.bumpMap}
          bumpScale={0.045}
          color="#76523b"
          roughness={0.94}
        />
      </mesh>
      <mesh position={[-0.1, 0.315, 0.08]} rotation={[-0.12, -0.18, 0.12]} scale={[0.92, 0.28, 0.68]} castShadow>
        <dodecahedronGeometry args={[0.12, 1]} />
        <meshStandardMaterial
          map={barkTex.map}
          bumpMap={barkTex.bumpMap}
          bumpScale={0.04}
          color="#664632"
          roughness={0.94}
        />
      </mesh>

      {/* Natural Curved Wooden Branches */}
      <mesh geometry={mainBranchGeo} castShadow>
        <meshStandardMaterial
          map={barkTex.map}
          bumpMap={barkTex.bumpMap}
          bumpScale={0.03}
          color="#60422e"
          roughness={0.92}
        />
      </mesh>
      <mesh geometry={armBranchGeo} castShadow>
        <meshStandardMaterial
          map={barkTex.map}
          bumpMap={barkTex.bumpMap}
          bumpScale={0.03}
          color="#654632"
          roughness={0.92}
        />
      </mesh>

      {/* Three Silver Rings & Hanging White Flip Cards */}
      <group ref={cardsRef} position={[-0.22, 0.8, 0.01]}>
        {[
          { x: -0.23, tex: tex0 },
          { x: 0, tex: tex1 },
          { x: 0.23, tex: tex2 },
        ].map((card, idx) => (
          <group key={idx} position={[card.x, 0, 0]}>
            {/* Silver Metal Ring */}
            <mesh position={[0, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
              <torusGeometry args={[0.046, 0.0085, 10, 20]} />
              <meshStandardMaterial color="#dce1e6" roughness={0.22} metalness={0.85} />
            </mesh>
            {/* Hanging White Flip Card */}
            <mesh position={[0, -0.15, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.185, 0.245, 0.016]} />
              <meshStandardMaterial color="#faf8f3" roughness={0.7} />
            </mesh>
            <mesh position={[0, -0.15, 0.0095]}>
              <planeGeometry args={[0.18, 0.238]} />
              <meshStandardMaterial map={card.tex} roughness={0.66} />
            </mesh>
            <mesh position={[0, -0.15, -0.0095]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[0.18, 0.238]} />
              <meshStandardMaterial map={card.tex} roughness={0.66} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Sculpted Pink Lily Flower at Branch Fork */}
      <group ref={flowerRef} position={[0.25, 0.74, 0.06]} rotation={[0.24, -0.22, 0.08]}>
        {[0, 1, 2, 3, 4, 5].map(i => {
          const angle = (i * Math.PI * 2) / 6;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.082, Math.sin(angle) * 0.082, 0.012]}
              rotation={[0.3, 0, angle - Math.PI / 2]}
              scale={[0.56, 1.32, 0.3]}
              castShadow
            >
              <sphereGeometry args={[0.068, 12, 10]} />
              <meshStandardMaterial color={lilyColor} roughness={0.5} />
            </mesh>
          );
        })}
        <mesh position={[0, 0, 0.036]}>
          <sphereGeometry args={[0.028, 12, 10]} />
          <meshStandardMaterial color="#f5cf5b" roughness={0.42} />
        </mesh>
      </group>

      {/* Small Yellow Blossom below the Pink Lily */}
      <group position={[0.22, 0.54, 0.06]}>
        {[0, 1, 2, 3, 4, 5].map(i => {
          const angle = (i * Math.PI * 2) / 6;
          return (
            <mesh key={i} position={[Math.cos(angle) * 0.044, Math.sin(angle) * 0.044, 0]} castShadow>
              <sphereGeometry args={[0.028, 10, 8]} />
              <meshStandardMaterial color="#f3d05c" roughness={0.58} />
            </mesh>
          );
        })}
        <mesh position={[0, 0, 0.016]}>
          <sphereGeometry args={[0.024, 10, 8]} />
          <meshStandardMaterial color="#c98d2b" roughness={0.58} />
        </mesh>
      </group>

      {/* Lush Climbing Green Vine Leaves */}
      {[
        [0.14, 0.34, 0.08, 0.062],
        [0.19, 0.42, 0.07, 0.058],
        [0.11, 0.49, 0.05, 0.052],
        [0.14, 0.88, 0.03, 0.054],
        [0.07, 0.94, 0.02, 0.048],
        [0.22, 0.96, 0.01, 0.044],
      ].map(([lx, ly, lz, s], idx) => (
        <mesh key={idx} position={[lx, ly, lz]} scale={[1.28, 0.65, 0.48]} rotation={[0.2, idx * 0.7, 0.32]} castShadow>
          <sphereGeometry args={[s, 10, 8]} />
          <meshStandardMaterial color={idx % 2 === 0 ? '#5b9448' : '#74ad59'} roughness={0.78} />
        </mesh>
      ))}

      {/* Red & Warm Coral Berries at Stem Base */}
      <mesh position={[0.14, 0.31, 0.13]} castShadow>
        <sphereGeometry args={[0.036, 12, 10]} />
        <meshStandardMaterial color="#d94d46" roughness={0.45} />
      </mesh>
      <mesh position={[0.24, 0.28, 0.11]} castShadow>
        <sphereGeometry args={[0.032, 12, 10]} />
        <meshStandardMaterial color="#e67e3e" roughness={0.45} />
      </mesh>
    </group>
  );
}
