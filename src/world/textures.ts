import * as THREE from 'three';
import type { WorldAnniversarySummary, WorldTodoSummary } from './types';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  { srgb = true, repeatX = 1, repeatY = 1 }: { srgb?: boolean; repeatX?: number; repeatY?: number } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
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

function seededNoise(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface ProceduralTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

let cachedWood: ProceduralTexturePair | null = null;
let cachedMoss: ProceduralTexturePair | null = null;
let cachedBark: ProceduralTexturePair | null = null;
let cachedTerracotta: ProceduralTexturePair | null = null;
let cachedLinenBump: THREE.CanvasTexture | null = null;

/** Warm oak wood grain map + bumpMap */
export function getWoodTextures(): ProceduralTexturePair {
  if (cachedWood) return cachedWood;
  const rand = seededNoise(1024);
  const [cMap, ctx] = makeCanvas(256, 256);
  const [cBump, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#bc8656';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const y = rand() * 256;
    const thickness = 1 + rand() * 3.5;
    const dark = rand() > 0.45;
    ctx.strokeStyle = dark ? 'rgba(116, 70, 38, 0.22)' : 'rgba(232, 192, 146, 0.2)';
    ctx.lineWidth = thickness;
    bctx.strokeStyle = dark ? 'rgba(72, 72, 72, 0.35)' : 'rgba(182, 182, 182, 0.28)';
    bctx.lineWidth = thickness;

    ctx.beginPath();
    bctx.beginPath();
    const waveAmp = 2 + rand() * 5;
    const phase = rand() * Math.PI * 2;
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 2 + phase) * waveAmp;
      if (x === 0) {
        ctx.moveTo(x, wy);
        bctx.moveTo(x, wy);
      } else {
        ctx.lineTo(x, wy);
        bctx.lineTo(x, wy);
      }
    }
    ctx.stroke();
    bctx.stroke();
  }

  cachedWood = {
    map: configureTexture(cMap, { srgb: true, repeatX: 2, repeatY: 2 }),
    bumpMap: configureTexture(cBump, { srgb: false, repeatX: 2, repeatY: 2 }),
  };
  return cachedWood;
}

/** Lush organic moss / grass micro-stipple map + bumpMap */
export function getMossTextures(): ProceduralTexturePair {
  if (cachedMoss) return cachedMoss;
  const rand = seededNoise(2048);
  const [cMap, ctx] = makeCanvas(256, 256);
  const [cBump, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#89ad6b';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, 256, 256);

  const palette = ['#749a56', '#98bb78', '#688c4b', '#a8c885', '#7ea361'];
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 1.2 + rand() * 3.8;
    ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    ctx.globalAlpha = 0.25 + rand() * 0.45;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const shade = Math.floor(110 + rand() * 125);
    bctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bctx.globalAlpha = 0.45;
    bctx.beginPath();
    bctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    bctx.fill();
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  cachedMoss = {
    map: configureTexture(cMap, { srgb: true, repeatX: 3, repeatY: 3 }),
    bumpMap: configureTexture(cBump, { srgb: false, repeatX: 3, repeatY: 3 }),
  };
  return cachedMoss;
}

/** Textured dark tree bark map + deep bumpMap */
export function getBarkTextures(): ProceduralTexturePair {
  if (cachedBark) return cachedBark;
  const rand = seededNoise(3072);
  const [cMap, ctx] = makeCanvas(256, 256);
  const [cBump, bctx] = makeCanvas(256, 256);

  ctx.fillStyle = '#6c4932';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#6b6b6b';
  bctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 160; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const h = 18 + rand() * 68;
    const w = 1.5 + rand() * 4.5;
    const isCrevice = rand() > 0.42;
    ctx.fillStyle = isCrevice ? 'rgba(54, 32, 20, 0.5)' : 'rgba(146, 102, 72, 0.36)';
    ctx.fillRect(x, y, w, h);
    bctx.fillStyle = isCrevice ? 'rgba(28, 28, 28, 0.65)' : 'rgba(218, 218, 218, 0.5)';
    bctx.fillRect(x, y, w, h);
  }

  cachedBark = {
    map: configureTexture(cMap, { srgb: true, repeatX: 2, repeatY: 2 }),
    bumpMap: configureTexture(cBump, { srgb: false, repeatX: 2, repeatY: 2 }),
  };
  return cachedBark;
}

/** Stratified warm terracotta & ochre earth underside matching concept-b */
export function getTerracottaLayerTextures(): ProceduralTexturePair {
  if (cachedTerracotta) return cachedTerracotta;
  const rand = seededNoise(4096);
  const [cMap, ctx] = makeCanvas(256, 256);
  const [cBump, bctx] = makeCanvas(256, 256);

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#8d5d3d');
  grad.addColorStop(0.24, '#b87f54');
  grad.addColorStop(0.48, '#cb9363');
  grad.addColorStop(0.72, '#a96f48');
  grad.addColorStop(1, '#855336');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Horizontal sedimentary strata bands
  for (let band = 0; band < 18; band++) {
    const y = (band / 18) * 256;
    const h = 6 + rand() * 14;
    ctx.fillStyle = band % 2 === 0 ? 'rgba(230, 181, 134, 0.16)' : 'rgba(92, 54, 32, 0.16)';
    ctx.fillRect(0, y, 256, h);
    bctx.fillStyle = band % 2 === 0 ? 'rgba(165, 165, 165, 0.25)' : 'rgba(85, 85, 85, 0.25)';
    bctx.fillRect(0, y, 256, h);
  }

  // Tactile mineral speckles
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.8 + rand() * 2.2;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(244, 208, 170, 0.18)' : 'rgba(74, 44, 26, 0.22)';
    ctx.fillRect(x, y, r, r);
    const shade = Math.floor(90 + rand() * 110);
    bctx.fillStyle = `rgba(${shade},${shade},${shade},0.35)`;
    bctx.fillRect(x, y, r, r);
  }

  cachedTerracotta = {
    map: configureTexture(cMap, { srgb: true, repeatX: 2, repeatY: 1 }),
    bumpMap: configureTexture(cBump, { srgb: false, repeatX: 2, repeatY: 1 }),
  };
  return cachedTerracotta;
}

/** Fine woven linen fabric bumpMap for the todo journal cover */
export function getLinenBumpTexture(): THREE.CanvasTexture {
  if (cachedLinenBump) return cachedLinenBump;
  const [cBump, bctx] = makeCanvas(128, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);
  for (let p = 0; p < 128; p += 4) {
    bctx.fillStyle = p % 8 === 0 ? 'rgba(215, 215, 215, 0.35)' : 'rgba(70, 70, 70, 0.25)';
    bctx.fillRect(0, p, 128, 2);
    bctx.fillRect(p, 0, 2, 128);
  }
  cachedLinenBump = configureTexture(cBump, { srgb: false, repeatX: 2, repeatY: 2 });
  return cachedLinenBump;
}

/** Minimalist high-legibility linen book cover displaying core `done/total` progress */
export function createTodoBookTexture(todo: WorldTodoSummary): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 640);

  // Warm tactile linen background
  ctx.fillStyle = '#f5ecd9';
  ctx.fillRect(0, 0, 512, 640);

  // Subtle woven threads
  ctx.strokeStyle = 'rgba(130, 86, 52, 0.06)';
  ctx.lineWidth = 2;
  for (let y = 12; y < 640; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Warm leather spine & gold accent strip on left
  ctx.fillStyle = '#8c5838';
  ctx.fillRect(0, 0, 70, 640);
  ctx.fillStyle = '#d3a252';
  ctx.fillRect(70, 0, 8, 640);

  // Soft debossed cover frame
  ctx.strokeStyle = 'rgba(155, 114, 78, 0.32)';
  ctx.lineWidth = 5;
  roundRect(ctx, 108, 64, 356, 512, 24);
  ctx.stroke();

  // Cream inset label plaque
  ctx.fillStyle = '#fffdf8';
  ctx.strokeStyle = '#dfd0b8';
  ctx.lineWidth = 4;
  roundRect(ctx, 118, 128, 336, 338, 28);
  ctx.fill();
  ctx.stroke();

  // Minimalist oversized `done/total` fraction
  ctx.fillStyle = '#3b2b22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const countText = `${todo.done}/${todo.total}`;
  ctx.font = countText.length >= 5 ? '700 124px Georgia, serif' : '700 154px Georgia, serif';
  ctx.fillText(countText, 286, 276);

  // Clean progress bar beneath the fraction
  const barX = 166;
  const barY = 392;
  const barW = 240;
  const barH = 22;
  ctx.fillStyle = '#efe2cd';
  roundRect(ctx, barX, barY, barW, barH, 11);
  ctx.fill();

  const ratio = todo.total > 0 ? Math.min(1, todo.done / todo.total) : 0;
  if (ratio > 0) {
    ctx.fillStyle = ratio >= 1 ? '#57825c' : '#c98e40';
    roundRect(ctx, barX, barY, Math.max(22, barW * ratio), barH, 11);
    ctx.fill();
  }

  // Subtle overdue wax-seal dot in top-right corner when overdue tasks exist
  if (todo.overdue > 0) {
    ctx.fillStyle = '#c85a3b';
    ctx.beginPath();
    ctx.arc(428, 106, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffaf2';
    ctx.font = '700 22px Georgia, serif';
    ctx.fillText(String(Math.min(99, todo.overdue)), 428, 107);
  }

  return configureTexture(canvas);
}

/** Oversized crisp Polaroid photo card: large clear photo + clean bottom title */
export function createPolaroidTexture(
  featured: WorldAnniversarySummary['featured'] | undefined,
  img?: HTMLImageElement | null,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 600);

  // Tactile Polaroid warm paper frame
  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, 512, 600);
  ctx.strokeStyle = '#e2d4bd';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 592);

  // Generous photo window
  const px = 34;
  const py = 34;
  const pw = 444;
  const ph = 420;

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
    const grad = ctx.createLinearGradient(px, py, px, py + ph);
    const theme = featured?.theme ?? '恋爱';
    if (theme === '生日') {
      grad.addColorStop(0, '#fae0c2');
      grad.addColorStop(1, '#f0b1a4');
    } else if (theme === '成长') {
      grad.addColorStop(0, '#d8ead9');
      grad.addColorStop(1, '#b1cfb9');
    } else if (theme === '生活') {
      grad.addColorStop(0, '#f5e4cb');
      grad.addColorStop(1, '#dcb58f');
    } else {
      grad.addColorStop(0, '#f8d6de');
      grad.addColorStop(0.55, '#f8cba9');
      grad.addColorStop(1, '#d59987');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, pw, ph);

    // Warm sun & soft hills
    ctx.fillStyle = 'rgba(255, 250, 238, 0.88)';
    ctx.beginPath();
    ctx.arc(px + pw * 0.5, py + ph * 0.43, 68, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(130, 82, 52, 0.24)';
    ctx.beginPath();
    ctx.moveTo(px, py + ph);
    ctx.quadraticCurveTo(px + pw * 0.32, py + ph * 0.67, px + pw * 0.62, py + ph * 0.82);
    ctx.quadraticCurveTo(px + pw * 0.86, py + ph * 0.72, px + pw, py + ph * 0.86);
    ctx.lineTo(px + pw, py + ph);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Crisp bottom white-margin title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = featured ? '#3c2e26' : '#7a6654';
  ctx.font = '700 50px "PingFang SC", "Microsoft YaHei", sans-serif';
  const title = featured
    ? featured.name.length > 7
      ? `${featured.name.slice(0, 6)}…`
      : featured.name
    : '挂一张纪念照';
  ctx.fillText(title, 256, 526);

  return configureTexture(canvas);
}

/** Wooden hanging countdown tag texture for the left pillar of the memory arch */
export function createWoodTagTexture(label: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 224);

  // Warm pale birch/oak wood tag base
  ctx.fillStyle = '#edd8b7';
  ctx.fillRect(0, 0, 256, 224);

  // Subtle horizontal wood grain streaks
  ctx.strokeStyle = 'rgba(140, 96, 58, 0.14)';
  ctx.lineWidth = 3;
  for (let y = 24; y < 224; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + 6);
    ctx.stroke();
  }

  // Carved border
  ctx.strokeStyle = '#b4875a';
  ctx.lineWidth = 8;
  roundRect(ctx, 10, 10, 236, 204, 24);
  ctx.stroke();

  // Top hanging punch hole
  ctx.fillStyle = '#926742';
  ctx.beginPath();
  ctx.arc(128, 38, 12, 0, Math.PI * 2);
  ctx.fill();

  // Bold high-contrast countdown text
  ctx.fillStyle = '#3b291f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = label.length >= 4 ? '700 66px "PingFang SC", "Microsoft YaHei", Georgia, serif' : '700 84px "PingFang SC", "Microsoft YaHei", Georgia, serif';
  ctx.fillText(label, 128, 134);

  return configureTexture(canvas);
}

/** High-DPI miniature hanging flip card matching the user's ceramic-branch reference */
export function createFlipCardTexture(label: string, accent: 'month' | 'digit'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 340);

  ctx.fillStyle = '#faf8f4';
  ctx.fillRect(0, 0, 256, 340);

  ctx.strokeStyle = '#dcd3c3';
  ctx.lineWidth = 8;
  roundRect(ctx, 6, 6, 244, 328, 18);
  ctx.stroke();

  // Top punch hole for metal ring
  ctx.fillStyle = '#c8beb0';
  ctx.beginPath();
  ctx.arc(128, 42, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (accent === 'month') {
    ctx.save();
    ctx.translate(128, 198);
    if (label.length >= 3) {
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = '#3f3630';
      ctx.font = '700 78px Georgia, serif';
      ctx.fillText(label, 0, 0);
    } else {
      ctx.fillStyle = '#90485b';
      ctx.font = '700 98px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(label, 0, 0);
    }
    ctx.restore();
  } else {
    ctx.font = '700 174px Georgia, serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#362e28';
    ctx.strokeText(label, 128, 202);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 128, 202);
  }

  return configureTexture(canvas);
}
