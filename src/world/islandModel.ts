import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const gold = 0xd48a42,
  wood = 0xa25933,
  cream = 0xffedce;
const greens = [0x738744, 0x9cb857, 0x486b41, 0xb7c661];

export function makeIsland(scene: T.Scene) {
  function put<M extends T.Object3D>(parent: T.Object3D, obj: M, x: number, y: number, z: number) {
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  function group(parent: T.Object3D, x: number, y: number, z: number) {
    return put(parent, new T.Group(), x, y, z);
  }
  function solid(parent: T.Object3D, shape: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const mesh = put(parent, new T.Mesh(shape, new T.MeshStandardMaterial({ color })), x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  function box(
    parent: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.05,
  ) {
    return solid(parent, new RoundedBoxGeometry(w, h, d, 2, r), color, x, y, z);
  }
  function pot(
    parent: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    h: number,
  ) {
    return solid(parent, new T.CylinderGeometry(top, bottom, h, 48), color, x, y, z);
  }
  function arc(
    parent: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    tube: number,
    length = Math.PI,
  ) {
    return solid(parent, new T.TorusGeometry(radius, tube, 12, 48, length), color, x, y, z);
  }
  // Batch the small clay shapes together, including the moss and petals.
  const beads = new T.InstancedMesh(new T.SphereGeometry(1, 12, 8), new T.MeshStandardMaterial(), 640);
  scene.add(beads);
  beads.castShadow = beads.receiveShadow = true;
  let count = 0;
  const stamp = new T.Object3D();
  function oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number, angle = 0) {
    stamp.position.set(x, y, z);
    stamp.scale.set(w, h, d);
    stamp.rotation.z = angle;
    stamp.updateMatrix();
    beads.setMatrixAt(count, stamp.matrix);
    beads.setColorAt(count++, new T.Color(color));
  }
  function bloom(x: number, y: number, z: number, r: number, color: number) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      oval(color, x + r * Math.cos(a), y + r * Math.sin(a), z, r * 0.95, r * 0.6, r * 0.62, a);
    }
    oval(0xffbb44, x, y, z + 0.05, r * 0.76, r * 0.76, r * 0.68);
  }
  function surface(parent: T.Object3D, x: number, y: number, z: number, w: number, h: number, flat = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = Math.round((384 * h) / w);
    const ctx = canvas.getContext('2d')!;
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const mesh = put(parent, new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map })), x, y, z);
    if (flat) mesh.rotation.x = -Math.PI / 2;
    function paint(lines: string[], bg = '#ffefcf', size = 80) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 384, canvas.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#70422b';
      ctx.font = 'bold ' + size + 'px serif';
      lines.forEach((line, i) => ctx.fillText(line, 192, ((i + 0.5) * canvas.height) / lines.length, 348));
      map.needsUpdate = true;
    }
    return { mesh, ctx, map, paint };
  }

  pot(scene, 0x9a5338, 0, -1.67, 0, 3.54, 1.62, 2.16);
  pot(scene, 0xc87945, 0, -1.02, 0, 3.79, 3.21, 0.92);
  pot(scene, wood, 0, -0.39, 0, 3.91, 3.74, 0.48);
  pot(scene, 0xa7b865, 0, -0.11, 0, 3.87, 3.91, 0.26);
  pot(scene, 0xe4b575, 0, 0.024, 0, 3.18, 3.19, 0.05);
  for (let i = 0; i < 104; i++) {
    const a = i * 2.4,
      r = 3.23 + 0.48 * Math.sin(i * 13);
    oval(greens[i % 4], r * Math.sin(a), 0.04, r * Math.cos(a), 0.29, 0.12 + 0.09 * Math.cos(i), 0.29);
    if (i % 4 === 0) oval(0xffdd96, r * Math.sin(a), 0.23, r * Math.cos(a), 0.08, 0.07, 0.08);
    if (i % 3 === 0) oval(greens[i % 4], 2.29 * Math.sin(a), -2.12, 2.29 * Math.cos(a), 0.37, 0.22, 0.37);
  }
  for (let i = 0; i < 13; i++) {
    oval(i % 2 ? 0xd39165 : 0xf2cd98, Math.sin(i * 3.8) * 0.42, 0.06, -3 + i * 0.27, 0.41, 0.07, 0.27);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = side * (2.3 + 0.16 * i);
      oval(greens[i % 4], x, 0.34, 0.65, 0.18, 0.48, 0.19, (3 - i) * side * 0.46);
    }
    bloom(2.67 * side, 0.59, 0.94, 0.17, side === 1 ? 0xffb576 : 0xffb4a7);
    bloom(3.03 * side, 0.38, 1.15, 0.1, cream);
    for (let i = 0; i < 7; i++)
      oval(cream, side * (2.75 + 0.45 * i), 5.3 + Math.sin(i) * 0.46, -2, 0.89, 0.45 + 0.22 * Math.sin(i), 0.72);
    for (let i = 0; i < 5; i++)
      oval(cream, side * (2.6 + 0.42 * i), -4.45 + Math.sin(i) * 0.35, 2, 0.74, 0.38 + 0.2 * Math.sin(i), 0.6);
  }

  for (let i = 0; i < 8; i++) {
    const a = 1.7 * i;
    for (let j = 0; j < 5 + (i % 4); j++) {
      const r = 3.81 - 0.11 * j;
      oval(
        greens[j % 4],
        Math.sin(a) * r + 0.06 * Math.sin(j * 2),
        -0.17 * j,
        Math.cos(a) * r,
        0.17,
        0.21,
        0.16,
        0.4 * Math.cos(j),
      );
    }
  }
  const arch = group(scene, -1.56, 0, -1.32);
  for (const x of [-1.21, 1.21]) {
    pot(arch, wood, x, 1, 0, 0.127, 0.15, 2);
    pot(arch, gold, x, 0.2, 0, 0.19, 0.23, 0.32);
    pot(arch, gold, x, 2, 0, 0.16, 0.16, 0.13);
    for (let i = 0; i < 8; i++)
      oval(
        greens[i % 4],
        x - 1.56 + 0.17 * Math.cos(i * 3),
        0.27 + i * 0.22,
        -1.18,
        0.12,
        0.26,
        0.102,
        Math.sin(i * 3.1 + 1),
      );
  }
  arc(arch, 0xbb7242, 0, 2, 0, 1.21, 0.127);
  arc(arch, gold, 0, 2, 0, 1.36, 0.035);
  box(arch, wood, 0, 2.29, 0, 2.41, 0.046, 0.06);
  bloom(-2.69, 2.36, -1.12, 0.18, 0xff978b);
  bloom(-2.46, 2.71, -1.15, 0.13, cream);
  arch.scale.y = 1.19;
  const photo = group(arch, 0, 2.3, 0.08);
  box(photo, cream, 0, -0.83, 0, 1.46, 1.7, 0.09);
  box(photo, gold, 0, 0, 0.11, 0.15, 0.4, 0.12);
  const print = surface(photo, 0, -0.76, 0.051, 1.29, 1.19);
  const caption = surface(photo, 0, -1.49, 0.051, 1.3, 0.29);

  const plant = group(scene, 1.69, 0, -1.03);
  pot(plant, cream, 0, 0.53, 0, 1.04, 0.74, 0.89);
  pot(plant, 0xe4a061, 0, 0.19, 0, 0.8, 0.81, 0.12);
  pot(plant, wood, 0, 0.98, 0, 0.98, 0.99, 0.06);
  arc(plant, 0xffdfb6, 0, 0.96, 0, 1.01, 0.094, Math.PI * 2).rotation.x = Math.PI / 2;
  arc(plant, wood, 0, 1.66, 0, 1.15, 0.084);
  for (const x of [-1, 1]) {
    pot(plant, wood, x * 1.08, 1.28, 0, 0.09, 0.105, 0.85).rotation.z = -x * 0.18;
    for (let i = 0; i < 8; i++)
      oval(
        greens[i % 4],
        1.69 + x * (0.93 + 0.21 * Math.cos(i * 3)),
        1 + i * 0.2,
        -0.96,
        0.136,
        0.33,
        0.13,
        x * Math.cos(i * 3) * 0.87,
      );
  }
  for (let i = 0; i < 10; i++)
    oval(
      greens[i % 4],
      1.69 + 0.8 * Math.sin(i * 2),
      1.1,
      -0.65 + 0.28 * Math.cos(i),
      0.16,
      0.33,
      0.15,
      Math.sin(i),
    );
  bloom(2.54, 1.32, -0.32, 0.19, 0xffb0ad);
  bloom(0.84, 1.11, -0.44, 0.125, 0xffc65e);
  box(plant, wood, 0, 2.43, 0.16, 2.32, 0.105, 0.1);
  plant.scale.y = 1.1;
  const cards = [-0.62, 0, 0.62].map((x) => {
    arc(plant, gold, x, 2.37, 0.2, 0.134, 0.03, Math.PI * 2).rotation.y = Math.PI / 2;
    const hinge = group(plant, x, 2.35, 0.26);
    box(hinge, cream, 0, -0.44, 0, 0.573, 0.84, 0.08);
    return { hinge, face: surface(hinge, 0, -0.46, 0.045, 0.54, 0.74) };
  });

  const desk = group(scene, -0.24, 0, 1.92);
  for (const x of [-1.91, 1.91])
    for (const z of [-0.88, 0.88]) {
      box(desk, wood, x, 0.57, z, 0.28, 1.07, 0.28);
      box(desk, gold, x, 0.17, z, 0.29, 0.21, 0.29);
    }
  box(desk, wood, 0, 0.92, 0, 4.12, 0.47, 2);
  for (const x of [-1.02, 1.02]) {
    box(desk, 0xcb8050, x, 0.91, 1.02, 1.96, 0.37, 0.12);
    pot(desk, gold, x, 0.91, 1.13, 0.1, 0.095, 0.13).rotation.x = Math.PI / 2;
  }
  box(desk, 0x9f5731, 0, 1.19, 0, 4.54, 0.24, 2.47, 0.09);
  for (let i = 0; i < 6; i++)
    box(desk, i % 2 ? 0xe6a467 : 0xe1a064, 0, 1.32, -1 + 0.4 * i, 4.49, 0.079, 0.398, 0.032);
  pot(desk, gold, -1.91, 1.42, -0.55, 0.29, 0.34, 0.125);
  pot(desk, wood, -1.91, 1.98, -0.55, 0.052, 0.06, 1.1);
  arc(desk, wood, -1.83, 2.53, -0.55, 0.08, 0.053);
  const shade = pot(desk, 0xdb8346, -1.75, 2.39, -0.55, 0.16, 0.35, 0.41);
  pot(desk, cream, -1.75, 2.19, -0.55, 0.35, 0.35, 0.05);
  const lamp = put(desk, new T.PointLight(0xffb451, 3, 3), -1.75, 2.07, -0.55);
  box(desk, 0xb74431, 1.97, 1.42, 0.12, 0.095, 0.1, 1.42).rotation.y = -0.13;
  const book = group(desk, 0.17, 1.37, 0.045);
  box(book, 0x96472e, 0.775, 0.042, 0, 1.6, 0.084, 2.01);
  box(book, cream, 0.746, 0.116, 0, 1.495, 0.1, 1.91);
  const cover = group(book, 0, 0.18, 0);
  box(cover, 0xb85439, 0.777, 0.033, 0, 1.59, 0.07, 2.01);
  const title = surface(cover, 0.78, 0.071, 0, 1.39, 1.83, true);
  const left = surface(cover, 0.78, -0.006, 0, 1.484, 1.907, true);
  left.mesh.rotation.y = Math.PI;
  const right = surface(book, 0.75, 0.17, 0, 1.48, 1.909, true);
  box(book, 0xe2a453, 0.03, 0.153, 0, 0.103, 0.109, 2.026);
  box(book, 0x8b4638, 1.27, 0.103, 1.03, 0.14, 0.027, 0.32);
  const leaf = group(book, 0, 0.193, 0);
  const paper = surface(leaf, 0.75, 0, 0, 1.48, 1.909, true);
  paper.mesh.geometry.dispose();
  paper.mesh.geometry = new T.PlaneGeometry(1.48, 1.909, 24, 1);
  const verso = surface(leaf, 0.75, -0.003, 0, 1.48, 1.909, true);
  verso.mesh.geometry.dispose();
  verso.mesh.geometry = paper.mesh.geometry;
  verso.mesh.material.side = T.BackSide;
  verso.map.wrapS = T.RepeatWrapping;
  verso.map.repeat.x = -1;
  leaf.visible = false;
  beads.count = count;
  return {
    lamp,
    shade,
    cover,
    title,
    left,
    right,
    leaf,
    paper,
    verso,
    photo,
    print,
    caption,
    cards,
    arch,
    plant,
    desk,
  };
}
