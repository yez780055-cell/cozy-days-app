import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { createTodoBookTexture } from '../textures';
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

  const taskSignature = useMemo(
    () => todo.topTasks.map(t => `${t.id ?? ''}:${t.completed ? 1 : 0}:${t.text}`).join('|'),
    [todo.topTasks],
  );

  const coverTexture = useMemo(
    () => createTodoBookTexture(todo),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todo.total, todo.done, todo.overdue, taskSignature],
  );

  useEffect(() => () => coverTexture.dispose(), [coverTexture]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (bookRef.current) {
      const targetY = focused ? 0.34 : hovered ? 0.3 : 0.275;
      const targetRotX = focused ? -0.34 : -0.18;
      bookRef.current.position.y = THREE.MathUtils.damp(bookRef.current.position.y, targetY, 8, delta);
      bookRef.current.rotation.x = THREE.MathUtils.damp(bookRef.current.rotation.x, targetRotX, 8, delta);
    }
    if (ribbonRef.current) {
      ribbonRef.current.rotation.z = Math.sin(t * 1.9) * 0.08;
    }
  });

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, 0.32, 0]}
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
      {/* Warm Oak Writing Desk */}
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.07, 0.68]} />
        <meshStandardMaterial color="#b48053" roughness={0.72} metalness={0.04} />
      </mesh>
      {/* Desk bevel trim */}
      <mesh position={[0, 0.17, 0]} castShadow>
        <boxGeometry args={[0.84, 0.05, 0.6]} />
        <meshStandardMaterial color="#96633d" roughness={0.78} />
      </mesh>
      {/* 4 Tapered wooden legs */}
      {[
        [-0.36, 0.08, -0.24],
        [0.36, 0.08, -0.24],
        [-0.36, 0.08, 0.24],
        [0.36, 0.08, 0.24],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx, ly, lz]} castShadow>
          <cylinderGeometry args={[0.028, 0.02, 0.2, 8]} />
          <meshStandardMaterial color="#875534" roughness={0.8} />
        </mesh>
      ))}

      {/* Tilted Linen Todo Book */}
      <group ref={bookRef} position={[-0.08, 0.275, 0.05]} rotation={[-0.18, 0.08, 0]}>
        {/* Paper pages block */}
        <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.48, 0.055, 0.56]} />
          <meshStandardMaterial color="#fbf6ea" roughness={0.9} />
        </mesh>
        {/* Bottom hard cover */}
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.5, 0.015, 0.58]} />
          <meshStandardMaterial color="#8b5737" roughness={0.76} />
        </mesh>
        {/* Top linen cover with live CanvasTexture */}
        <mesh position={[0, 0.062, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <planeGeometry args={[0.49, 0.57]} />
          <meshStandardMaterial map={coverTexture} roughness={0.78} metalness={0.02} />
        </mesh>
        {/* Bookmark silk ribbon */}
        <mesh ref={ribbonRef} position={[0.14, 0.03, 0.31]} rotation={[0.35, 0, 0]} castShadow>
          <boxGeometry args={[0.045, 0.008, 0.14]} />
          <meshStandardMaterial color={todo.overdue > 0 ? '#c96238' : '#c79240'} roughness={0.55} />
        </mesh>
        {/* Overdue wax seal dot */}
        {todo.overdue > 0 && (
          <mesh position={[0.19, 0.072, -0.21]} castShadow>
            <cylinderGeometry args={[0.042, 0.045, 0.014, 16]} />
            <meshStandardMaterial color="#c95b3c" roughness={0.4} />
          </mesh>
        )}
      </group>

      {/* Brass Pen resting beside the book */}
      <mesh position={[0.28, 0.272, 0.08]} rotation={[Math.PI / 2, 0, 0.26]} castShadow>
        <cylinderGeometry args={[0.012, 0.009, 0.36, 10]} />
        <meshStandardMaterial color="#cfa04f" roughness={0.32} metalness={0.62} />
      </mesh>

      {/* Miniature Cozy Desk Lamp */}
      <group position={[-0.34, 0.255, -0.2]}>
        <mesh position={[0, 0.015, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.075, 0.03, 14]} />
          <meshStandardMaterial color="#7d4b2d" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0.13, 0]} castShadow>
          <cylinderGeometry args={[0.012, 0.014, 0.22, 8]} />
          <meshStandardMaterial color="#b98a4a" roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0.04, 0.24, 0.03]} rotation={[0.25, 0, -0.3]} castShadow>
          <coneGeometry args={[0.085, 0.11, 16, 1, true]} />
          <meshStandardMaterial
            color="#f5e1be"
            emissive={evening ? '#ffbf69' : '#f2c57c'}
            emissiveIntensity={evening ? 0.95 : 0.25}
            roughness={0.5}
            side={THREE.DoubleSide}
          />
        </mesh>
        {evening && <pointLight position={[0.05, 0.2, 0.05]} intensity={1.1} distance={2.2} color="#ffd089" />}
      </group>

      {/* Ceramic Mug (2 mugs when in paired shared space!) */}
      <group position={[0.31, 0.295, -0.17]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.048, 0.042, 0.085, 14]} />
          <meshStandardMaterial color="#fff8ee" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.036, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.04, 12]} />
          <meshStandardMaterial color="#7d4b2d" roughness={0.5} />
        </mesh>
      </group>
      {isPairedSpace && (
        <group position={[0.19, 0.29, -0.22]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.044, 0.038, 0.078, 14]} />
            <meshStandardMaterial color="#f5dce1" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.033, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.036, 12]} />
            <meshStandardMaterial color="#8f5b3f" roughness={0.5} />
          </mesh>
        </group>
      )}
    </group>
  );
}
