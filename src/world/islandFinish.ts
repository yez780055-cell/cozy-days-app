import * as T from 'three';

// Seeded grain. No image downloads or per-frame texture uploads.
export function finish(kind: 'walnut' | 'moss' | 'bark' | 'paper' | 'sand') {
  const canvas = document.createElement('canvas');
  const size = (canvas.width = canvas.height = 256);
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(size, size);
  let seed = 197;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  const values = Float32Array.from({ length: size * size }, random);
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const a = x - i,
      b = y - j;
    const sample = (dx: number, dy: number) => values[((j + dy) & 255) * size + ((i + dx) & 255)];
    return (1 - b) * ((1 - a) * sample(0, 0) + a * sample(1, 0)) + b * ((1 - a) * sample(0, 1) + a * sample(1, 1));
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const speck = random(),
        wide = noise(x / 32, y / 32),
        fine = noise(x / 5, y / 5);
      const line = y + 11 * noise(x / 84, y / 32) + 3 * noise(x / 39, y / 13);
      let value = 0;
      switch (kind) {
        case 'walnut':
          value =
            159 +
            50 * noise(x / 90, line / 11) +
            38 * noise(x / 27, line / 1.5) +
            12 * speck -
            25 * Math.pow(Math.sin(line * 0.63), 12);
          break;
        case 'bark':
          value = 90 + 78 * noise(x / 5, y / 90) + 69 * noise(x / 1.8, y / 26) + 25 * speck;
          break;
        case 'moss':
          value = 94 + 55 * wide + 52 * fine + 64 * speck;
          break;
        case 'paper':
          value = 247 + 3 * wide + 5 * speck;
          break;
        case 'sand':
          value = 204 + 30 * wide + 9 * fine + 12 * speck;
          break;
      }
      const idx = (y * size + x) * 4;
      pixels.data[idx] = pixels.data[idx + 1] = pixels.data[idx + 2] = value;
      pixels.data[idx + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  if (kind === 'bark') texture.repeat.set(6, 1);
  texture.anisotropy = 4;
  return texture;
}

export function contactMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, '#391203c0');
  gradient.addColorStop(0.66, '#48200877');
  gradient.addColorStop(1, '#562a0900');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
