import * as T from 'three';
import type { Journal } from './IslandContext';
import type { WorldSummary, WorldZone } from './types';
import { makeIsland } from './islandModel';
import { weekday } from '../features/todo/dates';

const ease = (t: number) => t * t * (3 - 2 * t);
const mix = T.MathUtils.lerp;

export function createIsland(root: HTMLElement, fail: () => void) {
  const canvas = root.querySelector('canvas')!;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  const ambient = new T.HemisphereLight(0xfff4df, 0xffd2ac, 1.73);
  const sun = new T.DirectionalLight(0xffecd3, 2.22);
  sun.position.set(-5, 10, 5);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 23 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.023;
  sun.shadow.bias = -0.0004;
  scene.add(ambient, sun);
  const m = makeIsland(scene);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 1,
    height = 1,
    frame = 0,
    disposed = false;
  let zone: WorldZone | null = null;
  let transitionStart = -Infinity,
    turnStart = -Infinity,
    lightStart = -Infinity;
  let forward = true,
    lit = true,
    lastDate = '';
  let photoKey: string | undefined;
  const pose = { todo: 0, period: 0, anniversary: 0 };
  let initial = { ...pose },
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
    const move = progress(transitionStart, zone ? 820 : 490);
    const turn = progress(turnStart, 540);
    const glow = progress(lightStart, 400);
    for (const key of ['todo', 'period', 'anniversary'] as const) {
      pose[key] = mix(initial[key], zone === key ? 1 : 0, ease(move));
    }
    const { todo, period, anniversary } = pose;
    const home = 1 - todo - period - anniversary;
    const aspect = width / height;
    const span =
      home * Math.max(8.95, 8.65 * aspect) +
      todo * Math.max(4.35, 7.6 * aspect) +
      period * Math.max(3.65, 5 * aspect) +
      anniversary * Math.max(3.85, 5.5 * aspect);
    camera.right = span / 2;
    camera.left = -span / 2;
    camera.top = span / aspect / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    const pitch = 0.59 * home + 1.18 * todo + 0.64 * period + 0.52 * anniversary;
    const target = new T.Vector3(
      -0.07 * todo + 1.69 * period - 1.56 * anniversary,
      0.46 * home + 1.55 * todo + 2.14 * period + 2.72 * anniversary,
      1.965 * todo - 0.77 * period - 1.32 * anniversary,
    );
    const offset = (span / aspect) * (0.29 * todo + 0.16 * period + 0.18 * anniversary);
    target.y -= offset * Math.cos(pitch);
    target.z += offset * Math.sin(pitch);
    camera.position.copy(target).add(new T.Vector3(0, 20 * Math.sin(pitch), 20 * Math.cos(pitch)));
    camera.lookAt(target);
    camera.updateMatrixWorld();
    m.cover.rotation.z = Math.PI * ease(Math.max(0, (todo - 0.26) / 0.74));
    m.photo.rotation.x = -0.14 - 0.34 * Math.sin(anniversary * Math.PI);
    m.photo.scale.setScalar(1 - ease(Math.max(0, (anniversary - 0.65) / 0.35)));
    // Fade the foreground when looking through it toward the back of the island.
    const opacity = 1 - ease(Math.min(1, (period + anniversary) * 1.45));
    m.desk.visible = opacity > 0;
    m.desk.traverse((obj) => {
      if (obj instanceof T.Mesh && obj.material.opacity !== opacity) {
        obj.material.transparent = opacity !== 1;
        obj.material.opacity = opacity;
      }
    });
    m.cards.forEach(({ hinge }, i) => {
      hinge.rotation.x = -0.2 - 0.88 * Math.sin(Math.PI * Math.max(0, (period - i * 0.1) / (1 - i * 0.1)));
    });
    m.leaf.visible = turn < 1 && todo > 0.98;
    if (m.leaf.visible) {
      const positions = m.paper.mesh.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i) / 1.48 + 0.5;
        positions.setZ(i, 0.16 * Math.sin(Math.PI * x) * Math.sin(Math.PI * turn));
      }
      positions.needsUpdate = true;
    }
    m.leaf.rotation.z = Math.PI * (forward ? ease(turn) : 1 - ease(turn));
    brightness = mix(lightFrom, lit ? 1 : 0, ease(glow));
    m.lamp.intensity = 3.2 * brightness;
    m.shade.material.emissive.setHex(0xff922a).multiplyScalar(0.77 * brightness);
    if (!zone) {
      projectButton('todo', 0.57, 1.54, 1.98, 2.56, 1.62);
      projectButton('lamp', -2.12, 2.14, 1.37, 1.05, 1.46);
      projectButton('anniversary', -1.56, 2.65, -1.32, 2.55, 2.16);
      projectButton('period', 1.69, 2.12, -1.03, 2.46, 2.36);
    }
    try {
      renderer.render(scene, camera);
    } catch {
      fail();
      return;
    }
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

  function journalPages({ date, tasks }: Journal) {
    if (lastDate && date !== lastDate && pose.todo > 0.98) {
      forward = date > lastDate;
      turnStart = performance.now();
      const outgoing = forward ? m.paper : m.verso;
      outgoing.ctx.drawImage((forward ? m.right : m.left).ctx.canvas, 0, 0);
      outgoing.map.needsUpdate = true;
    }
    lastDate = date;
    const done = tasks.filter((task) => task.completed).length;
    m.left.paint([date.slice(0, 4) + ' 年', date.slice(5).replace('-', ' / '), weekday(date)], '#fff1d3', 71);
    const left = m.left.ctx;
    left.strokeStyle = '#cc9367';
    left.lineWidth = 3;
    left.setLineDash([7, 7]);
    left.strokeRect(17, 17, 350, left.canvas.height - 34);
    const ctx = m.right.ctx;
    m.right.paint([]);
    ctx.fillStyle = '#914626';
    ctx.font = 'bold 47px serif';
    ctx.fillText(`待办  ${done} / ${tasks.length}`, 192, 78, 340);
    ctx.font = '40px sans-serif';
    for (let i = 0; i < 4; i++) {
      const task = tasks[i];
      ctx.fillStyle = '#d7b995';
      ctx.fillRect(30, 200 + i * 78, 324, 2);
      ctx.fillStyle = task?.completed ? '#507557' : '#744225';
      if (task) {
        const letters = Array.from(task.text);
        ctx.fillText(
          (task.completed ? '✓ ' : '○ ') + letters.slice(0, 6).join('') + (letters.length > 6 ? '…' : ''),
          192,
          162 + i * 78,
          330,
        );
      } else if (!i) ctx.fillText('暂无待办', 192, 162);
    }
    if (turnStart !== -Infinity) {
      const incoming = forward ? m.verso : m.paper;
      incoming.ctx.drawImage((forward ? m.left : m.right).ctx.canvas, 0, 0);
      incoming.map.needsUpdate = true;
    }
  }

  function update(
    next: WorldZone | null,
    summary: WorldSummary,
    journal: Journal | undefined,
    light: boolean,
    evening: boolean,
    cards?: string[],
  ) {
    if (zone !== next) {
      initial = { ...pose };
      zone = next;
      transitionStart = performance.now();
      turnStart = -Infinity;
      lastDate = '';
    }
    if (light !== lit) {
      lightFrom = brightness;
      lit = light;
      lightStart = performance.now();
    }
    ambient.intensity = evening ? 1.08 : 1.73;
    sun.intensity = evening ? 1.18 : 2.22;
    m.title.paint(['✿', '手 账', summary.todo.done + ' / ' + summary.todo.total], '#f4bc79', 98);
    if (zone === 'todo' && journal) journalPages(journal);
    m.cards.forEach(({ face }, i) =>
      face.paint(
        [(zone === 'period' && cards ? cards : summary.period.flipCards)[i]],
        '#fff1d7',
        i === 0 ? 144 : 230,
      ),
    );
    const featured = summary.anniversary.featured;
    m.caption.paint([featured ? Array.from(featured.name).slice(0, 7).join('') : '· · ·'], '#fff1d7', 60);
    const key = JSON.stringify([
      featured?.backgroundImage,
      featured?.backgroundX,
      featured?.backgroundY,
      featured?.days,
      featured?.theme,
    ]);
    if (photoKey !== key) {
      photoKey = key;
      m.print.paint([featured ? featured.days + ' 天' : '♡'], '#f3b499', 125);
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
    schedule();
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
