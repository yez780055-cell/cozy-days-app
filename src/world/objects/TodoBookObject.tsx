import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createTodoBookTexture, getLinenBumpTexture, getWoodTextures } from '../textures';
import type { WorldTodoSummary } from '../types';

export function TodoBookObject({
  position,
  todo,
  isPairedSpace,
  evening,
  focused,
  onSelect,
}: {
  position: [number, number, number];
  todo: WorldTodoSummary;
  isPairedSpace: boolean;
  evening: boolean;
  focused: boolean;
  onSelect: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const bookRef = useRef<THREE.Group>(null);
  const ribbonRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const woodTex = useMemo(() => getWoodTextures(), []);
  const linenBump = useMemo(() => getLinenBumpTexture(), []);

  const coverTexture = useMemo(
    () => createTodoBookTexture(todo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todo.total, todo.done, todo.overdue],
  );

  useEffect(() => () => coverTexture.dispose(), [coverTexture]);

  // Curved brass desk-lamp gooseneck
  const lampNeckGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(-0.02, 0.16, -0.01),
      new THREE.Vector3(0.02, 0.27, 0.02),
      new THREE.Vector3(0.07, 0.29, 0.04),
    ]);
    return new THREE.TubeGeometry(curve, 16, 0.011, 8, false);
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (bookRef.current) {
      const targetY = focused ? 0.34 : hovered ? 0.31 : 0.285;
      const targetRotX = focused ? -0.32 : -0.24;
      bookRef.current.position.y = THREE.MathUtils.damp(bookRef.current.position.y, targetY, 8, delta);
      bookRef.current.rotation.x = THREE.MathUtils.damp(bookRef.current.rotation.x, targetRotX, 8, delta);
    }
    if (ribbonRef.current) {
      ribbonRef.current.rotation.z = Math.sin(t * 1.9) * 0.07;
    }
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, 0.34, 0]}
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
      {/* Circular Oak Floor Deck under the Desk (matching concept-b) */}
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <cylinderGeometry args={[0.58, 0.6, 0.026, 32]} />
        <meshStandardMaterial
          map={woodTex.map}
          bumpMap={woodTex.bumpMap}
          bumpScale={0.015}
          color="#b98657"
          roughness={0.8}
        />
      </mesh>

      {/* Warm Oak Writing Desk Top */}
      <mesh position={[0, 0.228, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.064, 0.68]} />
        <meshStandardMaterial
          map={woodTex.map}
          bumpMap={woodTex.bumpMap}
          bumpScale={0.016}
          color="#c89260"
          roughness={0.72}
          metalness={0.03}
        />
      </mesh>
      {/* Desk apron / bevel */}
      <mesh position={[0, 0.18, 0]} castShadow>
        <boxGeometry args={[0.84, 0.048, 0.6]} />
        <meshStandardMaterial
          map={woodTex.map}
          bumpMap={woodTex.bumpMap}
          bumpScale={0.012}
          color="#a46f44"
          roughness={0.78}
        />
      </mesh>
      {/* 4 Tapered wooden legs */}
      {[
        [-0.36, 0.095, -0.24],
        [0.36, 0.095, -0.24],
        [-0.36, 0.095, 0.24],
        [0.36, 0.095, 0.24],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx, ly, lz]} castShadow>
          <cylinderGeometry args={[0.028, 0.02, 0.19, 12]} />
          <meshStandardMaterial color="#8f5c39" roughness={0.78} />
        </mesh>
      ))}

      {/* Tilted Linen Todo Journal with Minimalist `done/total` Cover */}
      <group ref={bookRef} position={[-0.04, 0.278, 0.04]} rotation={[-0.16, 0.08, 0]}>
        {/* Paper pages block */}
        <mesh position={[0.01, 0.032, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.5, 0.062, 0.58]} />
          <meshStandardMaterial color="#fbf6ea" roughness={0.9} />
        </mesh>
        {/* Bottom hard cover */}
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.53, 0.016, 0.6]} />
          <meshStandardMaterial color="#8b5737" roughness={0.76} />
        </mesh>
        {/* Top linen cover with live CanvasTexture + woven linen bump */}
        <mesh position={[0, 0.066, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <planeGeometry args={[0.52, 0.59]} />
          <meshStandardMaterial
            map={coverTexture}
            bumpMap={linenBump}
            bumpScale={0.008}
            roughness={0.78}
            metalness={0.02}
          />
        </mesh>
        {/* Bookmark silk ribbon */}
        <mesh ref={ribbonRef} position={[0.14, 0.032, 0.32]} rotation={[0.34, 0, 0]} castShadow>
          <boxGeometry args={[0.045, 0.008, 0.14]} />
          <meshStandardMaterial color={todo.overdue > 0 ? '#c96238' : '#c79240'} roughness={0.55} />
        </mesh>
      </group>

      {/* Brass Pen resting beside the book */}
      <mesh position={[0.31, 0.272, 0.08]} rotation={[Math.PI / 2, 0, 0.22]} castShadow>
        <cylinderGeometry args={[0.011, 0.008, 0.34, 10]} />
        <meshStandardMaterial color="#cfa04f" roughness={0.32} metalness={0.62} />
      </mesh>

      {/* Miniature Cozy Brass Gooseneck Desk Lamp */}
      <group position={[-0.33, 0.26, -0.2]}>
        <mesh position={[0, 0.014, 0]} castShadow>
          <cylinderGeometry args={[0.068, 0.078, 0.028, 18]} />
          <meshStandardMaterial color="#c99a52" roughness={0.38} metalness={0.55} />
        </mesh>
        <mesh geometry={lampNeckGeo} castShadow>
          <meshStandardMaterial color="#c4944c" roughness={0.36} metalness={0.58} />
        </mesh>
        <mesh position={[0.085, 0.265, 0.045]} rotation={[0.3, 0, -0.35]} castShadow>
          <coneGeometry args={[0.095, 0.115, 20, 1, true]} />
          <meshStandardMaterial
            color="#fff2d6"
            emissive={evening ? '#ffbf69' : '#f7cd86'}
            emissiveIntensity={evening ? 1.05 : 0.35}
            roughness={0.45}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh position={[0.085, 0.24, 0.045]}>
          <sphereGeometry args={[0.028, 10, 10]} />
          <meshStandardMaterial color="#fff7df" emissive="#ffd185" emissiveIntensity={0.9} />
        </mesh>
        {evening && <pointLight position={[0.09, 0.22, 0.05]} intensity={1.1} distance={2.2} color="#ffd089" />}
      </group>

      {/* Ceramic Mug (2 mugs when in paired shared space) */}
      <group position={[0.32, 0.3, -0.18]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.048, 0.042, 0.084, 16]} />
          <meshStandardMaterial color="#fff8ee" roughness={0.34} />
        </mesh>
        <mesh position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.04, 14]} />
          <meshStandardMaterial color="#7d4b2d" roughness={0.5} />
        </mesh>
      </group>
      {isPairedSpace && (
        <group position={[0.2, 0.295, -0.22]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.044, 0.038, 0.078, 16]} />
            <meshStandardMaterial color="#f5dce1" roughness={0.34} />
          </mesh>
          <mesh position={[0, 0.033, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.036, 14]} />
            <meshStandardMaterial color="#8f5b3f" roughness={0.5} />
          </mesh>
        </group>
      )}
    </group>
  );
}
