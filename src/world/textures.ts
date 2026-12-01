import * as THREE from 'three';
import type { WorldAnniversarySummary, WorldTodoSummary } from './types';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** High-DPI linen book cover displaying live today todo count & progress */
export function createTodoBookTexture(todo: WorldTodoSummary): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 640);

  // Warm linen paper background
  ctx.fillStyle = '#f6eedc';
  ctx.fillRect(0, 0, 512, 640);

  // Subtle woven linen texture lines
  ctx.strokeStyle = 'rgba(125, 75, 45, 0.05)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 640; y += 14) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Book spine band on left
  ctx.fillStyle = '#8b5737';
  ctx.fillRect(0, 0, 58, 640);
  ctx.fillStyle = '#c79240';
  ctx.fillRect(58, 0, 6, 640);

  // Cream inset label card
  ctx.fillStyle = '#fffdf8';
  ctx.strokeStyle = '#d6c4a4';
  ctx.lineWidth = 4;
  roundRect(ctx, 96, 86, 366, 290, 20);
  ctx.fill();
  ctx.stroke();

  // Eyebrow
  ctx.fillStyle = '#8c6d53';
  ctx.font = '600 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TODAY · 今日待办', 279, 146);

  // Big clear progress fraction
  ctx.fillStyle = '#3c2e26';
  ctx.font = '700 96px Georgia, serif';
  const countText = todo.total > 0 ? `${todo.done}/${todo.total}` : '0';
  ctx.fillText(countText, 279, 256);

  // Progress bar track
  const barX = 144;
  const barY = 296;
  const barW = 270;
  const barH = 18;
  ctx.fillStyle = '#efe2cc';
  roundRect(ctx, barX, barY, barW, barH, 9);
  ctx.fill();

  const ratio = todo.total > 0 ? Math.min(1, todo.done / todo.total) : 0;
  if (ratio > 0) {
    ctx.fillStyle = ratio >= 1 ? '#537859' : '#c79240';
    roundRect(ctx, barX, barY, Math.max(18, barW * ratio), barH, 9);
    ctx.fill();
  }

  // Subtitle / status
  ctx.fillStyle = todo.overdue > 0 ? '#a94832' : '#756351';
  ctx.font = '500 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  const statusLine =
    todo.total === 0
      ? '今天还没有待办'
      : todo.done === todo.total
        ? '今日已全部完成 ✦'
        : todo.overdue > 0
          ? `另有 ${todo.overdue} 件待补完`
          : `还有 ${todo.total - todo.done} 件待完成`;
  ctx.fillText(statusLine, 279, 354);

  // Decorative ruled preview lines below
  ctx.textAlign = 'left';
  const preview = todo.topTasks.slice(0, 3);
  preview.forEach((task, idx) => {
    const py = 444 + idx * 54;
    ctx.fillStyle = task.completed ? '#537859' : '#d6c4a4';
    ctx.beginPath();
    ctx.arc(118, py - 8, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = task.completed ? '#978778' : '#4d3b31';
    ctx.font = '500 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    const clipped = task.text.length > 11 ? `${task.text.slice(0, 10)}…` : task.text;
    ctx.fillText(clipped, 140, py);
  });

  return configureTexture(canvas);
}

/** High-DPI Polaroid photo card for hanging anniversary frame */
export function createPolaroidTexture(
  featured: WorldAnniversarySummary['featured'] | undefined,
  img?: HTMLImageElement | null,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(420, 500);

  // Polaroid warm paper frame
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 420, 500);
  ctx.strokeStyle = '#e5d8c2';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 414, 494);

  // Photo window
  const px = 28;
  const py = 28;
  const pw = 364;
  const ph = 326;

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();

  if (img && img.complete && img.naturalWidth > 0) {
    const scale = Math.max(pw / img.naturalWidth, ph / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const ox = ((featured?.backgroundX ?? 50) / 100) * (pw - dw);
    const oy = ((featured?.backgroundY ?? 50) / 100) * (ph - dh);
    ctx.drawImage(img, px + ox, py + oy, dw, dh);
  } else {
    // Cozy theme-tinted sunset illustration fallback
    const grad = ctx.createLinearGradient(px, py, px, py + ph);
    const theme = featured?.theme ?? '恋爱';
    if (theme === '生日') {
      grad.addColorStop(0, '#f9d8b6');
      grad.addColorStop(1, '#f3b3a6');
    } else if (theme === '成长') {
      grad.addColorStop(0, '#d7e7d8');
      grad.addColorStop(1, '#b8d3bf');
    } else if (theme === '生活') {
      grad.addColorStop(0, '#f3e1c8');
      grad.addColorStop(1, '#dfb995');
    } else {
      grad.addColorStop(0, '#f7d5dc');
      grad.addColorStop(0.55, '#f8c9a8');
      grad.addColorStop(1, '#d49a89');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, pw, ph);

    // Warm sun & hills silhouette
    ctx.fillStyle = 'rgba(255, 250, 236, 0.85)';
    ctx.beginPath();
    ctx.arc(px + pw * 0.5, py + ph * 0.45, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(125, 75, 45, 0.25)';
    ctx.beginPath();
    ctx.moveTo(px, py + ph);
    ctx.quadraticCurveTo(px + pw * 0.3, py + ph * 0.68, px + pw * 0.62, py + ph * 0.82);
    ctx.quadraticCurveTo(px + pw * 0.85, py + ph * 0.72, px + pw, py + ph * 0.86);
    ctx.lineTo(px + pw, py + ph);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Polaroid bottom caption
  ctx.textAlign = 'center';
  if (featured) {
    ctx.fillStyle = '#3c2e26';
    ctx.font = '700 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    const title = featured.name.length > 9 ? `${featured.name.slice(0, 8)}…` : featured.name;
    ctx.fillText(title, 210, 412);

    ctx.fillStyle = '#8b4d5a';
    ctx.font = '700 34px Georgia, serif';
    const daysLabel = featured.days === 0 ? '就是今天 ✦' : `${featured.days} 天后`;
    ctx.fillText(daysLabel, 210, 462);
  } else {
    ctx.fillStyle = '#756351';
    ctx.font = '600 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('挂上第一个纪念日', 210, 434);
  }

  return configureTexture(canvas);
}

/** High-DPI miniature hanging flip card matching the user's ceramic-branch reference */
export function createFlipCardTexture(label: string, accent: 'month' | 'digit'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 340);

  // Tactile matte white card
  ctx.fillStyle = '#faf8f4';
  ctx.fillRect(0, 0, 256, 340);

  // Subtle rounded border shadow
  ctx.strokeStyle = '#ded6c8';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 332);

  // Top punch hole for metal ring
  ctx.fillStyle = '#cfc5b6';
  ctx.beginPath();
  ctx.arc(128, 42, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (accent === 'month') {
    ctx.save();
    ctx.translate(128, 194);
    if (label.length >= 3) {
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#433b35';
      ctx.font = '700 72px Georgia, serif';
      ctx.fillText(label, 0, 0);
    } else {
      ctx.fillStyle = '#90485b';
      ctx.font = '700 94px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(label, 0, 0);
    }
    ctx.restore();
  } else {
    // Double-lined outlined numeral inspired by the reference photo
    ctx.font = '700 168px Georgia, serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#3c342e';
    ctx.strokeText(label, 128, 200);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 128, 200);
  }

  return configureTexture(canvas);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
