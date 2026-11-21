/// <reference lib="webworker" />
import { ARENA_RADIUS, createInitialArenaBlocks } from './arenaLayout';
import { ArenaId, DestructibleBlueprint } from './types';

interface GenerateTexturesRequest {
  id: number;
  type: 'generateTextures';
}

interface PrepareArenaRequest {
  id: number;
  type: 'prepareArena';
  arenaId: ArenaId;
}

type WorkerRequest = GenerateTexturesRequest | PrepareArenaRequest;

interface RawTextureBuffer {
  width: number;
  height: number;
  data: ArrayBuffer;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function fillRectRgba(
  buf: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  r: number,
  g: number,
  b: number,
  a = 255
): void {
  const sx = Math.max(0, Math.floor(x0));
  const sy = Math.max(0, Math.floor(y0));
  const ex = Math.min(w, Math.ceil(x0 + rw));
  const ey = Math.min(h, Math.ceil(y0 + rh));
  const alpha = a / 255;
  const inv = 1 - alpha;

  for (let y = sy; y < ey; y++) {
    let idx = (y * w + sx) * 4;
    for (let x = sx; x < ex; x++) {
      if (a >= 255) {
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
        buf[idx + 3] = 255;
      } else {
        buf[idx] = Math.round(buf[idx] * inv + r * alpha);
        buf[idx + 1] = Math.round(buf[idx + 1] * inv + g * alpha);
        buf[idx + 2] = Math.round(buf[idx + 2] * inv + b * alpha);
        buf[idx + 3] = 255;
      }
      idx += 4;
    }
  }
}

function drawLineRgba(
  buf: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  thickness: number,
  r: number,
  g: number,
  b: number,
  a = 255
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
  const half = Math.max(0.5, thickness * 0.5);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + dx * t;
    const py = y0 + dy * t;
    fillRectRgba(buf, w, h, px - half, py - half, thickness, thickness, r, g, b, a);
  }
}

function generateFloorTextures(rand: () => number): {
  albedo: RawTextureBuffer;
  bump: RawTextureBuffer;
} {
  const size = 512;
  const fBuf = new Uint8ClampedArray(size * size * 4);
  const fbBuf = new Uint8ClampedArray(size * size * 4);

  // Base travertine & neutral bump
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    fBuf[idx] = 60;
    fBuf[idx + 1] = 54;
    fBuf[idx + 2] = 62;
    fBuf[idx + 3] = 255;

    fbBuf[idx] = 128;
    fbBuf[idx + 1] = 128;
    fbBuf[idx + 2] = 128;
    fbBuf[idx + 3] = 255;
  }

  // Stone grain speckles
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const sz = 1 + rand() * 3.2;
    const lum = 46 + Math.floor(rand() * 38);
    fillRectRgba(fBuf, size, size, x, y, sz, sz, lum + 6, lum + 1, lum + 8, 255);
    const b = 100 + Math.floor(rand() * 60);
    fillRectRgba(fbBuf, size, size, x, y, sz, sz, b, b, b, 255);
  }

  // Carved stone tile seams
  const step = 64;
  for (let p = 0; p < size; p += step) {
    fillRectRgba(fBuf, size, size, p - 1, 0, 3, size, 30, 26, 36, 255);
    fillRectRgba(fBuf, size, size, 0, p - 1, size, 3, 30, 26, 36, 255);
    fillRectRgba(fbBuf, size, size, p - 2, 0, 4, size, 32, 32, 32, 255);
    fillRectRgba(fbBuf, size, size, 0, p - 2, size, 4, 32, 32, 32, 255);
  }

  // Brass diamond accent inlays
  for (let x = 0; x < size; x += step * 2) {
    for (let y = 0; y < size; y += step * 2) {
      const cx = x + step;
      const cy = y + step;
      const r = step - 10;
      drawLineRgba(fBuf, size, size, cx, cy - r, cx + r, cy, 1.5, 214, 168, 92, 82);
      drawLineRgba(fBuf, size, size, cx + r, cy, cx, cy + r, 1.5, 214, 168, 92, 82);
      drawLineRgba(fBuf, size, size, cx, cy + r, cx - r, cy, 1.5, 214, 168, 92, 82);
      drawLineRgba(fBuf, size, size, cx - r, cy, cx, cy - r, 1.5, 214, 168, 92, 82);
    }
  }

  return {
    albedo: { width: size, height: size, data: fBuf.buffer },
    bump: { width: size, height: size, data: fbBuf.buffer },
  };
}

function generateStoneTextures(rand: () => number): {
  albedo: RawTextureBuffer;
  bump: RawTextureBuffer;
} {
  const size = 512;
  const sBuf = new Uint8ClampedArray(size * size * 4);
  const sbBuf = new Uint8ClampedArray(size * size * 4);

  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    sBuf[idx] = 139;
    sBuf[idx + 1] = 123;
    sBuf[idx + 2] = 108;
    sBuf[idx + 3] = 255;

    sbBuf[idx] = 144;
    sbBuf[idx + 1] = 144;
    sbBuf[idx + 2] = 144;
    sbBuf[idx + 3] = 255;
  }

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = 112 + Math.floor(rand() * 34);
      fillRectRgba(sBuf, size, size, bx + 2, by + 2, colW - 4, rowH - 4, shade + 16, shade + 5, shade - 6, 255);
      const bs = 132 + Math.floor(rand() * 44);
      fillRectRgba(sbBuf, size, size, bx + 3, by + 3, colW - 6, rowH - 6, bs, bs, bs, 255);
    }
  }

  // Weathering pits & mineral noise
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const sz = 1 + rand() * 2.5;
    if (rand() > 0.5) {
      fillRectRgba(sBuf, size, size, x, y, sz, sz, 30, 22, 20, 42);
    } else {
      fillRectRgba(sBuf, size, size, x, y, sz, sz, 235, 218, 195, 36);
    }
  }

  // Horizontal arcane brass trim band
  fillRectRgba(sBuf, size, size, 0, 240, size, 16, 180, 140, 74, 90);
  fillRectRgba(sBuf, size, size, 0, 240, size, 2, 40, 32, 26, 154);
  fillRectRgba(sBuf, size, size, 0, 254, size, 2, 40, 32, 26, 154);

  return {
    albedo: { width: size, height: size, data: sBuf.buffer },
    bump: { width: size, height: size, data: sbBuf.buffer },
  };
}

function generateCrackedEmissive(rand: () => number): RawTextureBuffer {
  const size = 256;
  const buf = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    buf[i * 4 + 3] = 255;
  }

  const drawCrack = (sx: number, sy: number, angle: number, len: number, depth: number) => {
    if (depth <= 0 || len < 6) return;
    let cx = sx;
    let cy = sy;
    const r = 255;
    const g = depth > 2 ? 170 : 85;
    const b = depth > 2 ? 68 : 17;
    const thick = Math.max(1.2, depth * 1.15);
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      angle += (rand() - 0.5) * 0.7;
      const nx = cx + Math.cos(angle) * (len / steps);
      const ny = cy + Math.sin(angle) * (len / steps);
      drawLineRgba(buf, size, size, cx, cy, nx, ny, thick, r, g, b, 255);
      cx = nx;
      cy = ny;
      if (rand() > 0.55) {
        drawCrack(cx, cy, angle + (rand() > 0.5 ? 0.75 : -0.75), len * 0.55, depth - 1);
      }
    }
  };

  for (let i = 0; i < 7; i++) {
    drawCrack(128 + (rand() - 0.5) * 40, 128 + (rand() - 0.5) * 40, rand() * Math.PI * 2, 110, 3);
  }

  return { width: size, height: size, data: buf.buffer };
}

function generateCrystalAlbedo(rand: () => number): RawTextureBuffer {
  const size = 256;
  const buf = new Uint8ClampedArray(size * size * 4);

  // Diagonal gradient #1e3a5f -> #38bdf8 -> #7c3aed
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = (x + y) / (size * 2);
      let r: number;
      let g: number;
      let b: number;
      if (t < 0.45) {
        const u = t / 0.45;
        r = 30 + (56 - 30) * u;
        g = 58 + (189 - 58) * u;
        b = 95 + (248 - 95) * u;
      } else {
        const u = (t - 0.45) / 0.55;
        r = 56 + (124 - 56) * u;
        g = 189 + (58 - 189) * u;
        b = 248 + (237 - 248) * u;
      }
      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(r);
      buf[idx + 1] = Math.round(g);
      buf[idx + 2] = Math.round(b);
      buf[idx + 3] = 255;
    }
  }

  // Faceted specular triangles
  for (let i = 0; i < 40; i++) {
    const x0 = rand() * size;
    const y0 = rand() * size;
    const x1 = x0 + (rand() - 0.5) * 90;
    const y1 = y0 + (rand() - 0.5) * 90;
    const x2 = x0 + (rand() - 0.5) * 90;
    const y2 = y0 + (rand() - 0.5) * 90;
    const alpha = 0.05 + rand() * 0.14;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(y0, y1, y2)));
    const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(denom) < 0.001) continue;

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / denom;
        const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / denom;
        const w2 = 1 - w0 - w1;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
          const idx = (py * size + px) * 4;
          buf[idx] = Math.min(255, Math.round(buf[idx] * (1 - alpha) + 255 * alpha));
          buf[idx + 1] = Math.min(255, Math.round(buf[idx + 1] * (1 - alpha) + 255 * alpha));
          buf[idx + 2] = Math.min(255, Math.round(buf[idx + 2] * (1 - alpha) + 255 * alpha));
        }
      }
    }
  }

  return { width: size, height: size, data: buf.buffer };
}

function generateRadialTexture(
  size: number,
  rCol: number,
  gCol: number,
  bCol: number,
  stops: Array<[number, number]>
): RawTextureBuffer {
  const buf = new Uint8ClampedArray(size * size * 4);
  const half = size * 0.5;
  const maxR = half - 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dist = Math.hypot(x + 0.5 - half, y + 0.5 - half);
      const t = Math.min(1, dist / maxR);
      let alpha = 0;
      for (let s = 0; s < stops.length - 1; s++) {
        const [t0, a0] = stops[s];
        const [t1, a1] = stops[s + 1];
        if (t >= t0 && t <= t1) {
          const u = (t - t0) / Math.max(0.0001, t1 - t0);
          alpha = a0 + (a1 - a0) * u;
          break;
        }
      }
      const idx = (y * size + x) * 4;
      buf[idx] = rCol;
      buf[idx + 1] = gCol;
      buf[idx + 2] = bCol;
      buf[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
    }
  }
  return { width: size, height: size, data: buf.buffer };
}

/**
 * Pure-math column-major 4x4 TRS matrix (XYZ Euler order, matching Three.js Object3D.updateMatrix)
 */
function writeTrsMatrix(
  out: Float32Array,
  offset: number,
  px: number,
  py: number,
  pz: number,
  rx: number,
  ry: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number
): void {
  const cx = Math.cos(rx);
  const sinX = Math.sin(rx);
  const cy = Math.cos(ry);
  const sinY = Math.sin(ry);
  const cz = Math.cos(rz);
  const sinZ = Math.sin(rz);

  const ae = cx * cz;
  const af = cx * sinZ;
  const be = sinX * cz;
  const bf = sinX * sinZ;

  out[offset + 0] = cy * cz * sx;
  out[offset + 1] = (af + be * sinY) * sx;
  out[offset + 2] = (bf - ae * sinY) * sx;
  out[offset + 3] = 0;

  out[offset + 4] = -cy * sinZ * sy;
  out[offset + 5] = (ae - bf * sinY) * sy;
  out[offset + 6] = (be + af * sinY) * sy;
  out[offset + 7] = 0;

  out[offset + 8] = sinY * sz;
  out[offset + 9] = -sinX * cy * sz;
  out[offset + 10] = cx * cy * sz;
  out[offset + 11] = 0;

  out[offset + 12] = px;
  out[offset + 13] = py;
  out[offset + 14] = pz;
  out[offset + 15] = 1;
}

function computeArenaCrags(arenaId: ArenaId): {
  cragCount: number;
  cragMatrices: Float32Array;
  cragColors: Float32Array;
} {
  const cragCount = 44;
  const cragMatrices = new Float32Array(cragCount * 16);
  const cragColors = new Float32Array(cragCount * 3);

  for (let i = 0; i < cragCount; i++) {
    const ang = (i / cragCount) * Math.PI * 2 + (i % 3) * 0.08;
    const dist = ARENA_RADIUS + 11 + (i % 5) * 9.5;
    const h = 4.5 + (i % 7) * 4.2;
    const w = 3.5 + (i % 4) * 2.2;
    const px = Math.cos(ang) * dist;
    const py = -9 + (i % 4) * 3.2;
    const pz = Math.sin(ang) * dist;
    const rx = arenaId === 'glacier' ? 0 : (i % 3) * 0.25;
    const ry = ang * 1.7;
    const rz = arenaId === 'glacier' ? (i % 2 === 0 ? 0.08 : -0.08) : ((i + 1) % 3) * 0.2;

    writeTrsMatrix(cragMatrices, i * 16, px, py, pz, rx, ry, rz, w, h, w * 0.85);

    const shade = 0.72 + (i % 5) * 0.08;
    if (arenaId === 'foundry') {
      cragColors[i * 3 + 0] = Math.min(1, shade * 1.15);
      cragColors[i * 3 + 1] = shade * 0.72;
      cragColors[i * 3 + 2] = shade * 0.65;
    } else if (arenaId === 'glacier') {
      cragColors[i * 3 + 0] = shade * 0.82;
      cragColors[i * 3 + 1] = Math.min(1, shade * 1.05);
      cragColors[i * 3 + 2] = Math.min(1, shade * 1.25);
    } else {
      cragColors[i * 3 + 0] = shade;
      cragColors[i * 3 + 1] = shade * 0.94;
      cragColors[i * 3 + 2] = Math.min(1, shade * 1.05);
    }
  }

  return { cragCount, cragMatrices, cragColors };
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'generateTextures') {
    const rand = seededRand(42077);

    self.postMessage({ id: msg.id, type: 'progress', progress: 0.12 });
    const floor = generateFloorTextures(rand);

    self.postMessage({ id: msg.id, type: 'progress', progress: 0.45 });
    const stone = generateStoneTextures(rand);

    self.postMessage({ id: msg.id, type: 'progress', progress: 0.72 });
    const crackedEmissive = generateCrackedEmissive(rand);

    self.postMessage({ id: msg.id, type: 'progress', progress: 0.86 });
    const crystalAlbedo = generateCrystalAlbedo(rand);
    const contactShadow = generateRadialTexture(128, 6, 5, 12, [
      [0, 0.72],
      [0.6, 0.28],
      [1, 0],
    ]);
    const particleGlow = generateRadialTexture(128, 255, 255, 255, [
      [0, 1],
      [0.28, 0.82],
      [0.65, 0.22],
      [1, 0],
    ]);

    self.postMessage({ id: msg.id, type: 'progress', progress: 1.0 });

    const transferables: Transferable[] = [
      floor.albedo.data,
      floor.bump.data,
      stone.albedo.data,
      stone.bump.data,
      crackedEmissive.data,
      crystalAlbedo.data,
      contactShadow.data,
      particleGlow.data,
    ];

    self.postMessage(
      {
        id: msg.id,
        type: 'texturesReady',
        textures: {
          floorAlbedo: floor.albedo,
          floorBump: floor.bump,
          stoneAlbedo: stone.albedo,
          stoneBump: stone.bump,
          crackedEmissive,
          crystalAlbedo,
          contactShadow,
          particleGlow,
        },
      },
      transferables
    );
    return;
  }

  if (msg.type === 'prepareArena') {
    self.postMessage({ id: msg.id, type: 'progress', progress: 0.3 });
    const blocks: DestructibleBlueprint[] = createInitialArenaBlocks(msg.arenaId);

    self.postMessage({ id: msg.id, type: 'progress', progress: 0.75 });
    const crags = computeArenaCrags(msg.arenaId);

    self.postMessage({ id: msg.id, type: 'progress', progress: 1.0 });
    self.postMessage(
      {
        id: msg.id,
        type: 'arenaReady',
        arenaId: msg.arenaId,
        blocks,
        cragCount: crags.cragCount,
        cragMatrices: crags.cragMatrices.buffer,
        cragColors: crags.cragColors.buffer,
      },
      [crags.cragMatrices.buffer, crags.cragColors.buffer]
    );
  }
};
