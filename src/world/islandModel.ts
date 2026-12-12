import { finish, contactMap } from './islandFinish';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const wood = 0xa25933,
  cream = 0xffedce;
const greens = [0x809334, 0xa2ac3c, 0x4b6423, 0x9fba48];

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
  const beads = new T.InstancedMesh(new T.SphereGeometry(1, 14, 9), new T.MeshStandardMaterial(), 640);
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
      oval(color, x + r * Math.cos(a), y + r * Math.sin(a), z, r * 1.12, r * 0.49, r * 0.42, a);
    }
    oval(0xffbb44, x, y, z + 0.05, r * 0.53, r * 0.53, r * 0.49);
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

  const walnut = finish('walnut'),
    bark = finish('bark'),
    moss = finish('moss'),
    sand = finish('sand'),
    paperGrain = finish('paper');
  const shadow = contactMap();
  function contact(parent: T.Object3D, x: number, y: number, z: number, w: number, d: number) {
    const plane = put(
      parent,
      new T.Mesh(
        new T.PlaneGeometry(w, d),
        new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }),
      ),
      x,
      y,
      z,
    );
    plane.rotation.x = -Math.PI / 2;
    return plane;
  }
  function timber<M extends T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>(obj: M) {
    obj.material.map = walnut;
    return obj;
  }
  function rod(parent: T.Object3D, color: number, r: number, ...points: [number, number, number][]) {
    const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
    return solid(parent, new T.TubeGeometry(path, Math.max(6, points.length * 4), r, 8), color, 0, 0, 0);
  }
  function turned(parent: T.Object3D, color: number, ...points: [number, number][]) {
    return solid(
      parent,
      new T.LatheGeometry(
        points.map((v) => new T.Vector2(...v)),
        72,
      ),
      color,
      0,
      0,
      0,
    );
  }
  let seed = 37;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  // Hand turned strata and exposed bark around the cut edge.
  turned(
    scene,
    0xb26740,
    [0, -3.67],
    [0.7, -3.58],
    [1.64, -3.29],
    [2.35, -2.87],
    [2.85, -2.41],
    [3.08, -2.24],
    [3.18, -2.04],
    [3.44, -1.72],
    [3.6, -1.36],
    [3.68, -0.99],
    [3.75, -0.61],
  ).material.map = walnut;
  turned(scene, 0xe2a95a, [3.32, -1.86], [3.58, -1.54], [3.72, -1.16], [3.75, -0.87], [3.81, -0.53]).material.map =
    walnut;
  turned(scene, 0xd99355, [2.55, -2.72], [2.98, -2.37], [3.15, -2.18], [3.22, -2.01]).material.map = walnut;
  const edge = pot(scene, 0x965435, 0, -0.36, 0, 3.88, 3.81, 0.65);
  edge.material.map = bark;
  edge.material.bumpMap = bark;
  edge.material.bumpScale = 0.12;
  pot(scene, 0xf7c588, 0, -0.008, 0, 3.84, 3.86, 0.076).material.map = sand;
  // Fine speckled cushions follow the winding path, leaving the wood visible.
  const turf = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), new T.MeshStandardMaterial({ map: moss }), 400);
  scene.add(turf);
  turf.receiveShadow = true;
  let clump = 0;
  function cushion(x: number, y: number, z: number, w: number, h: number, d: number) {
    stamp.position.set(x, y, z);
    stamp.rotation.set(0, rand() * 3, 0);
    stamp.scale.set(w, h, d);
    stamp.updateMatrix();
    turf.setMatrixAt(clump, stamp.matrix);
    turf.setColorAt(clump++, new T.Color([0x97a231, 0x8d902d, 0xa9ad3d, 0x78882c][clump % 4]));
  }
  for (let i = 0; i < 370; i++) {
    const a = rand() * Math.PI * 2,
      r = Math.sqrt(rand()) * 3.55;
    const x = r * Math.sin(a),
      z = r * Math.cos(a);
    if (Math.abs(x - 0.36 * Math.sin(z * 1.7)) < 0.68 + 0.28 * rand()) continue;
    cushion(x, 0.026, z, 0.29 + rand() * 0.24, 0.085 + rand() * 0.08, 0.28 + rand() * 0.15);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4,
      r = i % 2 ? 3.65 : 2.34,
      y = i % 2 ? -0.83 : -2.78;
    for (let j = 0; j < 7; j++) {
      const t = a + j * 0.053;
      cushion(r * Math.sin(t), y + 0.16 * rand(), r * Math.cos(t), 0.25, 0.24, 0.26);
    }
    const x = r * Math.sin(a),
      z = r * Math.cos(a);
    rod(
      scene,
      0x714426,
      0.016,
      [x, y, z],
      [x + 0.07, y - 0.27, z],
      [x - 0.06, y - 0.45, z],
      [x + 0.04, y - 0.58 - rand() * 0.48, z],
    );
    rod(scene, 0x734831, 0.012, [x, y - 0.36, z], [x + 0.11, y - 0.47, z], [x + 0.21, y - 0.7, z]);
  }
  turf.count = clump;
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.389 + 0.08 * (j % 2),
        z = -3.1 + j * 0.39;
      oval(
        [0xcda98a, 0xa68872, 0xe1c4a0, 0xb79b86][Math.floor(rand() * 4)],
        x,
        0.085,
        z,
        0.22 + rand() * 0.047,
        0.08 + rand() * 0.04,
        0.23,
      );
    }
  for (let i = 0; i < 12; i++) {
    const x = 1.1 + rand() * 1.2,
      z = 1.39 + rand() * 0.84,
      r = 0.053 + 0.13 * rand();
    oval(i % 2 ? 0xcdbda1 : 0x997555, x, 0.165, z, r * 1.3, r * 0.79, r);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const x = side * (1.44 + rand() * 0.64),
        z = -2.23 + rand() * 0.62;
      oval(greens[i % 4], x, 0.276, z, 0.089, 0.175 + 0.19 * rand(), 0.088, (rand() - 0.5) * 1.9);
    }
    for (let i = 0; i < 16; i++) {
      const x = side * (1.18 + rand() * 0.54),
        z = 2.31 + rand() * 0.53,
        r = 0.016 + rand() * 0.034;
      oval(i % 3 ? 0xffdd87 : 0xfff4cf, x, 0.161, z, r, r * 0.84, r);
    }
  }
  const arch = group(scene, 0, 0.09, -2.39);
  timber(
    rod(
      arch,
      0xc1814d,
      0.145,
      [-1.43, 0, 0],
      [-1.43, 1.58, 0],
      [-1.34, 2.38, 0],
      [-0.89, 2.98, 0],
      [0, 3.27, 0],
      [0.89, 2.98, 0],
      [1.34, 2.38, 0],
      [1.43, 1.58, 0],
      [1.43, 0, 0],
    ),
  );
  rod(
    arch,
    0xc09462,
    0.029,
    [-1.47, 2.31, 0],
    [-0.84, 2.13, 0.05],
    [0, 2.03, 0.1],
    [0.84, 2.13, 0.05],
    [1.47, 2.31, 0],
  );
  for (const side of [-1, 1]) {
    contact(arch, 1.43 * side, 0.058, 0, 0.98, 1);
    const pin = group(arch, 0.78 * side, 2.16, 0.07);
    pin.rotation.z = 0.22 * side;
    box(pin, cream, 0, -0.47, 0, 0.85, 0.91, 0.038);
    box(pin, side === 1 ? 0xb89d8e : 0xb99579, 0, -0.416, 0.021, 0.72, 0.66, 0.012);
    timber(box(pin, 0xf1b168, 0, 0, 0.072, 0.106, 0.38, 0.1));
    for (let i = 0; i < 3; i++)
      arc(arch, 0xe8bc7c, side * 1.4, 2.28 + 0.056 * i, 0, 0.16, 0.028, 2 * Math.PI).rotation.x = Math.PI / 2;
  }
  const photo = group(arch, 0, 2.036, 0.2);
  box(photo, cream, 0, -0.628, 0, 1.13, 1.31, 0.055);
  timber(box(photo, 0xebb97e, 0, 0.056, 0.095, 0.106, 0.4, 0.11));
  const print = surface(photo, 0, -0.542, 0.033, 0.994, 0.918);
  const caption = surface(photo, 0, -1.135, 0.033, 1.04, 0.24);
  const tag = group(arch, -1.44, 2.29, 0.2);
  rod(tag, wood, 0.018, [0, 0, 0], [0, -0.39, 0.12]);
  box(tag, 0xf1ce90, 0, -0.63, 0.12, 0.51, 0.58, 0.08);
  const days = surface(tag, 0, -0.64, 0.165, 0.46, 0.41);
  // Porcelain bowl and hand-bent calendar branch.
  const plant = group(scene, 2.32, 0.14, 0.75);
  plant.rotation.y = -0.31;
  contact(plant, 0, 0.043, 0, 2.61, 2.38);
  const bowl = turned(
    plant,
    0xffefd8,
    [0.01, 0],
    [0.61, 0],
    [0.74, 0.08],
    [0.89, 0.31],
    [0.98, 0.63],
    [0.985, 0.88],
    [0.966, 0.958],
    [0.899, 0.981],
    [0.856, 0.93],
    [0.825, 0.74],
    [0.01, 0.71],
  );
  bowl.material.roughness = 0.44;
  pot(plant, 0x633b26, 0, 0.807, 0, 0.874, 0.85, 0.083).material.map = bark;
  for (let i = 0; i < 26; i++) {
    const a = rand() * 6.28,
      r = Math.sqrt(rand()) * 0.74;
    oval(i % 2 ? 0x71482e : 0x4b2b20, 2.32 + Math.sin(a) * r, 1, 0.75 + Math.cos(a) * r, 0.112, 0.057, 0.09);
  }
  timber(
    rod(
      plant,
      0x98502a,
      0.076,
      [-0.35, 0.83, 0],
      [-0.88, 1.37, 0],
      [-1.13, 2.11, 0],
      [-0.76, 2.96, 0],
      [0.16, 3, 0],
      [1.41, 2.77, 0],
    ),
  );
  timber(rod(plant, 0x854629, 0.049, [1.12, 2.79, 0], [1.28, 2.12, 0.04], [1.06, 1.47, 0.09], [0.54, 1.08, 0]));
  for (const side of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const x = 2.32 + side * (0.93 + 0.2 * Math.sin(j * 1.28) + 0.15 * Math.cos(j * 3));
      oval(
        greens[j % 4],
        x,
        1.39 + 0.24 * j,
        0.78 + side * 0.31,
        0.104,
        0.251,
        0.063,
        side * (j % 2 ? -0.52 : 1.12),
      );
    }
    for (let j = 0; j < 7; j++) {
      const x = 2.32 + side * (0.8 + rand() * 0.44);
      oval(greens[j % 4], x, 0.39, 0.58 + rand() * 0.79, 0.092, 0.37, 0.105, (j - 3) * 0.37);
    }
  }
  bloom(1.36, 1.7, 1.16, 0.259, 0xffb6c4);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    oval(0xe06b78, 1.36 + 0.094 * Math.cos(a), 1.71 + 0.094 * Math.sin(a), 1.282, 0.155, 0.049, 0.025, a);
    oval(0x962e1b, 1.36 + 0.125 * Math.cos(a), 1.73 + 0.125 * Math.sin(a), 1.32, 0.025, 0.025, 0.024);
  }
  bloom(3.02, 1.36, 1.45, 0.141, 0xffcd39);
  const cards = [-0.59, 0, 0.59].map((x, i) => {
    const y = 3.02 - i * 0.069;
    const ring = arc(plant, 0xb39577, x, y, 0.09, 0.177, 0.037, Math.PI * 2);
    ring.rotation.y = Math.PI / 2;
    ring.material.metalness = 0.38;
    const hinge = group(plant, x, y - 0.144, 0.17);
    box(hinge, cream, 0, -0.461, 0, 0.53, 0.98, 0.062);
    return { hinge, face: surface(hinge, 0, -0.5, 0.034, 0.494, 0.781) };
  });
  const desk = group(scene, -1.86, 0.16, 1.27);
  desk.rotation.y = -0.55;
  const platform = timber(pot(desk, 0xce8a4e, 0, 0.037, 0, 1.68, 1.65, 0.112));
  platform.scale.z = 0.77;
  contact(desk, 0, 0.097, 0, 3, 2.32);
  for (const x of [-1.103, 1.103]) {
    for (const z of [-0.703, 0.703]) timber(box(desk, 0xc07a3d, x, 0.65, z, 0.191, 1.12, 0.191, 0.034));
    timber(box(desk, 0x995328, x, 0.759, 0, 0.147, 0.918, 1.38));
  }
  timber(box(desk, 0xcd793b, 0, 0.79, 0, 2.14, 0.823, 1.49));
  timber(box(desk, 0xc17c3d, 0, 1.182, 0, 2.68, 0.166, 1.96, 0.063));
  const top = timber(box(desk, 0xe7a359, 0, 1.267, 0, 2.703, 0.083, 1.969, 0.042));
  top.material.roughness = 0.72;
  // A hinged brass light with a warm frosted shade.
  const brass = 0xc8883e;
  function polish(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>) {
    mesh.material.metalness = 0.47;
    mesh.material.roughness = 0.31;
  }
  contact(desk, -0.99, 1.311, -0.19, 0.9, 0.8);
  polish(pot(desk, brass, -0.99, 1.361, -0.19, 0.274, 0.317, 0.103));
  polish(rod(desk, brass, 0.046, [-0.99, 1.38, -0.19], [-1.23, 2.11, -0.26]));
  polish(rod(desk, brass, 0.043, [-1.23, 2.11, -0.26], [-0.69, 2.61, -0.21]));
  for (const [x, y, z] of [
    [-1.23, 2.11, -0.26],
    [-0.69, 2.61, -0.21],
  ]) {
    polish(solid(desk, new T.SphereGeometry(0.088, 18, 12), brass, x, y, z));
  }
  const hood = group(desk, -0.69, 2.58, -0.21);
  hood.rotation.z = 0.29;
  hood.scale.setScalar(0.78);
  polish(pot(hood, brass, 0, -0.102, 0, 0.078, 0.19, 0.16));
  const shade = turned(
    hood,
    0xffc969,
    [0.002, -0.48],
    [0.29, -0.49],
    [0.344, -0.45],
    [0.324, -0.327],
    [0.241, -0.216],
    [0.172, -0.166],
    [0.002, -0.16],
  );
  const lamp = put(hood, new T.PointLight(0xffbb51, 1.4, 2), 0, -0.565, 0);
  const book = group(desk, 0.05, 1.319, 0.425);
  book.rotation.y = 0.78;
  contact(book, 0.55, -0.008, 0, 1.73, 2.075);
  timber(box(book, 0x945232, 0.537, 0.031, 0, 1.15, 0.069, 1.452, 0.045));
  for (let i = 0; i < 4; i++)
    box(book, i % 2 ? 0xffdfa9 : 0xf0bd81, 0.543, 0.079 + i * 0.031, 0, 1.113, 0.038, 1.423 - i * 0.003, 0.02);
  const page = box(book, 0xf5ddbf, 0.543, 0.195, 0, 1.108, 0.03, 1.41, 0.015);
  page.material.map = paperGrain;
  const cover = group(book, 0, 0.215, 0);
  const binding = box(cover, 0xffdc92, 0.538, 0.04, 0, 1.16, 0.079, 1.48, 0.05);
  binding.material.map = paperGrain;
  box(cover, 0xe1aa5b, 0.056, 0.08, 0, 0.012, 0.004, 1.42);
  const title = surface(cover, 0.573, 0.082, 0, 0.764, 0.553, true);
  title.mesh.material.transparent = true;
  box(book, 0x9f4937, 0.315, 0.106, 0.735, 0.084, 0.021, 0.094);
  const leaf = group(book, 0, 0.228, 0);
  const sheet = put(
    leaf,
    new T.Mesh(
      new T.PlaneGeometry(1.08, 1.398, 24, 1),
      new T.MeshStandardMaterial({
        side: T.DoubleSide,
        color: 0xffe5bc,
        map: paperGrain,
      }),
    ),
    0.54,
    0,
    0,
  );
  sheet.rotation.x = -Math.PI / 2;
  sheet.castShadow = true;
  leaf.visible = false;
  beads.count = count;
  return {
    lamp,
    shade,
    cover,
    title,
    leaf,
    sheet,
    photo,
    print,
    caption,
    days,
    cards,
    arch,
    plant,
    desk,
    book,
    page,
  };
}
