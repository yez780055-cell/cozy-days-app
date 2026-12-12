import * as T from 'three';
import { DESK_RETURN_MS } from './IslandContext';

import type { WorldSummary, WorldZone } from './types';
import { makeIsland } from './islandModel';

const ease = (t: number) => t * t * (3 - 2 * t);
const mix = T.MathUtils.lerp;

export function createIsland(root: HTMLElement, fail: () => void, onSettled: (value: boolean) => void) {
  const canvas = root.querySelector('canvas')!;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const ambient = new T.HemisphereLight(0xfff4df, 0xffd2ac, 1.73);
  const sun = new T.DirectionalLight(0xffecd3, 2.22);
  sun.position.set(-4, 7, 3);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 23 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.019;
  sun.shadow.radius = 3.3;
  sun.shadow.bias = -0.0004;
  scene.add(ambient, sun);
  const m = makeIsland(scene);
  const bookYaw = m.desk.rotation.y + m.book.rotation.y;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 1,
    height = 1,
    frame = 0,
    disposed = false;
  let zone: WorldZone | null = null;
  // Keep the last route while the active page closes, including mid-flight reversals.
  let route: WorldZone = 'todo';
  const anchors = {
    todo: m.page.getWorldPosition(new T.Vector3()),
    anniversary: m.photo.getWorldPosition(new T.Vector3()),
    period: m.cards[1].face.mesh.getWorldPosition(new T.Vector3()),
  };
  let transitionStart = -Infinity,
    turnStart = -Infinity,
    lightStart = -Infinity;
  let forward = true,
    lit = true,
    lastDate = '';
  let photoKey: string | undefined;
  let painted: WorldSummary | undefined;
  let zoom = 0,
    shadowsDirty = true,
    lastOpen = -1,
    wasTurning = false;
  let initial = 0,
    lightFrom = 1,
    brightness = 1;

  function projectButton(name: string, x: number, y: number, z: number, w: number, h: number) {
    const button = root.querySelector<HTMLButtonElement>(`[data-object="${name}"]`);
    if (!button) return;
    const point = new T.Vector3(x, y, z).project(camera);
    const scale = width / (camera.right - camera.left);
    Object.assign(button.style, {
      left: ((1 + point.x) * width) / 2 + 'px',
      top: ((1 - point.y) * height) / 2 + 'px',
      width: w * scale + 'px',
      height: h * scale + 'px',
    });
  }

  function schedule() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }
  function draw(now: number) {
    frame = 0;
    const progress = (start: number, duration: number) =>
      reduced.matches ? 1 : T.MathUtils.clamp((now - start) / duration, 0, 1);
    const move = progress(transitionStart, zone ? 1140 : DESK_RETURN_MS);
    const turn = progress(turnStart, 480);
    const glow = progress(lightStart, 360);
    const destination = zone ? 1 : 0;
    zoom = mix(initial, destination, ease(move));
    const aspect = width / height;
    // Interpolate scale logarithmically to avoid accelerating at the end of the push.
    const wide = Math.max(9.08, 9.9 * aspect);
    // The two original page backdrops are centered 9:16 frames with cover sizing.
    // Match their rope and date-card positions before handing off to the page.
    const frameAspect = Math.min(aspect, 9 / 16);
    const desk = route === 'todo';
    const arch = route === 'anniversary';
    const close = desk ? Math.min(1.045, 1.824 * aspect) : (arch ? 3.02 : 3.28) * frameAspect / (9 / 16);
    const span = wide * Math.pow(close / wide, zoom);
    const pitch = mix(0.49, desk ? 1.495 : arch ? 0.19 : 0.26, zoom);
    const yaw = (desk ? bookYaw : arch ? 0 : m.plant.rotation.y) * zoom;
    const endX = desk ? (1.108 / close - 1) / 2 + 0.012 : 0;
    const endY = desk ? -0.039 / aspect : (arch ? 0.18 : 0.19) / frameAspect;
    camera.right = span / 2;
    camera.left = -span / 2;
    camera.top = span / aspect / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();

    // Keep the selected object on the same shallow screen-space path on entry and exit.
    const anchor = anchors[route];
    const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = new T.Vector3(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
    const view = new T.Vector3().crossVectors(right, up);
    const homeX = anchor.x / wide;
    const homeY = ((anchor.y - 0.43) * Math.cos(0.49) - anchor.z * Math.sin(0.49)) / wide;
    const aim = anchor
      .clone()
      .addScaledVector(right, -span * mix(homeX, endX, zoom))
      .addScaledVector(up, -span * mix(homeY, endY, zoom));
    camera.position.copy(aim).addScaledVector(view, 20);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    const open = desk ? T.MathUtils.smoothstep(zoom, 0.31, 0.948) : 0;
    m.cover.rotation.z = Math.PI * open;
    m.leaf.visible = desk && turn < 1 && zoom === 1;
    if (m.leaf.visible) {
      const positions = m.sheet.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i) / 1.08 + 0.5;
        positions.setZ(i, 0.136 * Math.sin(Math.PI * x) * Math.sin(Math.PI * turn));
      }
      positions.needsUpdate = true;
      m.sheet.geometry.computeVertexNormals();
    }
    m.leaf.rotation.z = Math.PI * (forward ? ease(turn) : 1 - ease(turn));
    brightness = mix(lightFrom, lit ? 1 : 0, ease(glow));
    m.lamp.intensity = 0.59 * brightness;
    m.shade.material.emissive.setHex(0xffca57).multiplyScalar(0.58 * brightness);
    if (!zone) {
      projectButton('todo', anchors.todo.x, anchors.todo.y, anchors.todo.z, 1.86, 1.55);
      projectButton('lamp', -2.58, 2.21, 0.66, 1.03, 1.27);
      projectButton('anniversary', 0, 1.93, -2.39, 3.07, 2.43);
      projectButton('period', 2.32, 1.97, 0.75, 2.31, 2.93);
    }
    // Reuse static shadows. Only the cover and turning paper change the silhouette.
    renderer.shadowMap.needsUpdate = shadowsDirty || lastOpen !== open || turn < 1 || wasTurning;
    shadowsDirty = false;
    lastOpen = open;
    wasTurning = turn < 1;
    try {
      renderer.render(scene, camera);
    } catch {
      fail();
      return;
    }
    if (zone && move === 1) onSettled(true);
    if (move < 1 || turn < 1 || glow < 1) schedule();
  }
  function resize() {
    width = Math.max(1, root.clientWidth);
    height = Math.max(1, root.clientHeight);
    renderer.setSize(width, height, false);
    schedule();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  canvas.addEventListener('webglcontextlost', fail);

  function update(
    next: WorldZone | null,
    summary: WorldSummary,
    date: string | undefined,
    light: boolean,
    evening: boolean,
  ) {
    if (zone !== next) {
      initial = zoom;
      onSettled(false);
      zone = next;
      if (next) route = next;
      transitionStart = performance.now();
      turnStart = -Infinity;
      lastDate = '';
    }
    if (light !== lit) {
      lightFrom = brightness;
      lit = light;
      lightStart = performance.now();
    }
    ambient.intensity = evening ? 1.16 : 1.54;
    sun.intensity = evening ? 1.35 : 2.47;
    if (zone === 'todo' && date) {
      if (lastDate && date !== lastDate && zoom === 1) {
        forward = date > lastDate;
        turnStart = performance.now();
      }
      lastDate = date;
    }
    schedule();
    if (painted === summary) return;
    painted = summary;
    const title = m.title.ctx;
    title.clearRect(0, 0, 384, title.canvas.height);
    title.textAlign = 'center';
    title.textBaseline = 'middle';
    title.font = 'bold 138px serif';
    title.fillStyle = '#734426';
    title.fillText(summary.todo.done + ' / ' + summary.todo.total, 192, title.canvas.height / 2, 376);
    m.title.map.needsUpdate = true;
    m.cards.forEach(({ face }, i) => face.paint([summary.period.flipCards[i]], '#ffeed5', i === 0 ? 136 : 226));
    const featured = summary.anniversary.featured;
    m.days.paint([featured ? featured.days + '天' : '♡'], '#f0cd95', 166);
    m.caption.paint([featured ? Array.from(featured.name).slice(0, 7).join('') : '· · ·'], '#fff1d7', 60);
    const key = [featured?.backgroundX, featured?.backgroundY, featured?.theme, featured?.backgroundImage].join(
      '|',
    );
    if (photoKey !== key) {
      photoKey = key;
      m.print.paint([featured ? '♡' : '+'], '#c3987b', 125);
      if (featured?.backgroundImage) {
        const img = new Image();
        img.onload = () => {
          if (disposed || key !== photoKey) return;
          const { ctx, map } = m.print;
          const scale = Math.max(ctx.canvas.width / img.width, ctx.canvas.height / img.height);
          const w = img.width * scale,
            h = img.height * scale;
          ctx.drawImage(
            img,
            ((ctx.canvas.width - w) * (featured.backgroundX ?? 50)) / 100,
            ((ctx.canvas.height - h) * (featured.backgroundY ?? 50)) / 100,
            w,
            h,
          );
          map.needsUpdate = true;
          schedule();
        };
        img.src = featured.backgroundImage;
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    cancelAnimationFrame(frame);
    canvas.removeEventListener('webglcontextlost', fail);
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose();
        obj.material.map?.dispose();
        obj.material.dispose();
        if (obj instanceof T.InstancedMesh) obj.dispose();
      }
    });
    sun.shadow.dispose();
    renderer.dispose();
  }
  return { update, dispose };
}
