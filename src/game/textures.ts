import * as THREE from 'three';

export interface ProceduralTexturePack {
  floorAlbedo: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  stoneAlbedo: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  crackedEmissive: THREE.CanvasTexture;
  crystalAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildProceduralTextures(maxAniso: number): ProceduralTexturePack {
  const rand = seededRand(42077);

  // 1. Carved Travertine & Obsidian Sanctum Floor Albedo + Bump
  const [fCanvas, fCtx] = createCanvas(512, 512);
  const [fbCanvas, fbCtx] = createCanvas(512, 512);

  fCtx.fillStyle = '#3c363e';
  fCtx.fillRect(0, 0, 512, 512);
  fbCtx.fillStyle = '#808080';
  fbCtx.fillRect(0, 0, 512, 512);

  // Subtle stone grain speckles
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const sz = 1 + rand() * 3.2;
    const lum = 46 + Math.floor(rand() * 38);
    fCtx.fillStyle = `rgb(${lum + 6},${lum + 1},${lum + 8})`;
    fCtx.fillRect(x, y, sz, sz);
    const b = 100 + Math.floor(rand() * 60);
    fbCtx.fillStyle = `rgb(${b},${b},${b})`;
    fbCtx.fillRect(x, y, sz, sz);
  }

  // Carved stone tile seams & subtle gold inlay grid
  const step = 64;
  fCtx.strokeStyle = '#1e1a24';
  fCtx.lineWidth = 3;
  fbCtx.strokeStyle = '#202020';
  fbCtx.lineWidth = 4;
  for (let x = 0; x <= 512; x += step) {
    fCtx.beginPath();
    fCtx.moveTo(x, 0);
    fCtx.lineTo(x, 512);
    fCtx.stroke();

    fbCtx.beginPath();
    fbCtx.moveTo(x, 0);
    fbCtx.lineTo(x, 512);
    fbCtx.stroke();
  }
  for (let y = 0; y <= 512; y += step) {
    fCtx.beginPath();
    fCtx.moveTo(0, y);
    fCtx.lineTo(512, y);
    fCtx.stroke();

    fbCtx.beginPath();
    fbCtx.moveTo(0, y);
    fbCtx.lineTo(512, y);
    fbCtx.stroke();
  }

  // Subtle brass corner rivets & diamond accent inlays
  fCtx.strokeStyle = 'rgba(214, 168, 92, 0.32)';
  fCtx.lineWidth = 1.5;
  for (let x = 0; x < 512; x += step * 2) {
    for (let y = 0; y < 512; y += step * 2) {
      fCtx.beginPath();
      fCtx.moveTo(x + step, y + 10);
      fCtx.lineTo(x + step * 2 - 10, y + step);
      fCtx.lineTo(x + step, y + step * 2 - 10);
      fCtx.lineTo(x + 10, y + step);
      fCtx.closePath();
      fCtx.stroke();
    }
  }

  const floorAlbedo = new THREE.CanvasTexture(fCanvas);
  floorAlbedo.colorSpace = THREE.SRGBColorSpace;
  floorAlbedo.wrapS = THREE.RepeatWrapping;
  floorAlbedo.wrapT = THREE.RepeatWrapping;
  floorAlbedo.repeat.set(9, 9);
  floorAlbedo.anisotropy = maxAniso;

  const floorBump = new THREE.CanvasTexture(fbCanvas);
  floorBump.wrapS = THREE.RepeatWrapping;
  floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(9, 9);
  floorBump.anisotropy = maxAniso;

  // 2. Ancient Weathered Sandstone / Travertine Masonry for Destructible Pillars & Walls
  const [sCanvas, sCtx] = createCanvas(512, 512);
  const [sbCanvas, sbCtx] = createCanvas(512, 512);

  sCtx.fillStyle = '#8b7b6c';
  sCtx.fillRect(0, 0, 512, 512);
  sbCtx.fillStyle = '#909090';
  sbCtx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = 112 + Math.floor(rand() * 34);
      sCtx.fillStyle = `rgb(${shade + 16},${shade + 5},${shade - 6})`;
      sCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

      const bs = 132 + Math.floor(rand() * 44);
      sbCtx.fillStyle = `rgb(${bs},${bs},${bs})`;
      sbCtx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
    }
  }

  // Weathering pits & mineral noise
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const sz = 1 + rand() * 2.5;
    sCtx.fillStyle = rand() > 0.5 ? 'rgba(30,22,20,0.16)' : 'rgba(235,218,195,0.14)';
    sCtx.fillRect(x, y, sz, sz);
  }

  // Carved horizontal arcane trim band
  sCtx.fillStyle = 'rgba(180, 140, 74, 0.35)';
  sCtx.fillRect(0, 240, 512, 16);
  sCtx.strokeStyle = 'rgba(40, 32, 26, 0.6)';
  sCtx.lineWidth = 2;
  sCtx.strokeRect(0, 240, 512, 16);

  const stoneAlbedo = new THREE.CanvasTexture(sCanvas);
  stoneAlbedo.colorSpace = THREE.SRGBColorSpace;
  stoneAlbedo.wrapS = THREE.RepeatWrapping;
  stoneAlbedo.wrapT = THREE.RepeatWrapping;
  stoneAlbedo.anisotropy = maxAniso;

  const stoneBump = new THREE.CanvasTexture(sbCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.anisotropy = maxAniso;

  // 3. Glowing Fracture Cracks Texture (emissive map for damaged destructible masonry)
  const [cCanvas, cCtx] = createCanvas(256, 256);
  cCtx.fillStyle = '#000000';
  cCtx.fillRect(0, 0, 256, 256);

  const drawCrack = (sx: number, sy: number, angle: number, len: number, depth: number) => {
    if (depth <= 0 || len < 6) return;
    let cx = sx;
    let cy = sy;
    cCtx.strokeStyle = depth > 2 ? '#ffaa44' : '#ff5511';
    cCtx.lineWidth = Math.max(1, depth * 1.15);
    cCtx.beginPath();
    cCtx.moveTo(cx, cy);
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      angle += (rand() - 0.5) * 0.7;
      cx += Math.cos(angle) * (len / steps);
      cy += Math.sin(angle) * (len / steps);
      cCtx.lineTo(cx, cy);
      if (rand() > 0.55) {
        drawCrack(cx, cy, angle + (rand() > 0.5 ? 0.75 : -0.75), len * 0.55, depth - 1);
      }
    }
    cCtx.stroke();
  };

  for (let i = 0; i < 7; i++) {
    drawCrack(128 + (rand() - 0.5) * 40, 128 + (rand() - 0.5) * 40, rand() * Math.PI * 2, 110, 3);
  }
  const crackedEmissive = new THREE.CanvasTexture(cCanvas);
  crackedEmissive.colorSpace = THREE.SRGBColorSpace;
  crackedEmissive.wrapS = THREE.RepeatWrapping;
  crackedEmissive.wrapT = THREE.RepeatWrapping;

  // 4. Faceted Crystal Mana Obelisk Albedo
  const [crCanvas, crCtx] = createCanvas(256, 256);
  const grad = crCtx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#1e3a5f');
  grad.addColorStop(0.45, '#38bdf8');
  grad.addColorStop(1, '#7c3aed');
  crCtx.fillStyle = grad;
  crCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    crCtx.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.14})`;
    crCtx.beginPath();
    const x = rand() * 256;
    const y = rand() * 256;
    crCtx.moveTo(x, y);
    crCtx.lineTo(x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 90);
    crCtx.lineTo(x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 90);
    crCtx.closePath();
    crCtx.fill();
  }
  const crystalAlbedo = new THREE.CanvasTexture(crCanvas);
  crystalAlbedo.colorSpace = THREE.SRGBColorSpace;
  crystalAlbedo.anisotropy = maxAniso;

  // 5. Soft Radial Contact Shadow
  const [shCanvas, shCtx] = createCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(6, 5, 12, 0.72)');
  shGrad.addColorStop(0.6, 'rgba(6, 5, 12, 0.28)');
  shGrad.addColorStop(1, 'rgba(6, 5, 12, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // 6. Soft Particle Glow Sprite
  const [pCanvas, pCtx] = createCanvas(128, 128);
  const pGrad = pCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  pGrad.addColorStop(0, 'rgba(255,255,255,1)');
  pGrad.addColorStop(0.28, 'rgba(255,255,255,0.82)');
  pGrad.addColorStop(0.65, 'rgba(255,255,255,0.22)');
  pGrad.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 128, 128);
  const particleGlow = new THREE.CanvasTexture(pCanvas);
  particleGlow.colorSpace = THREE.SRGBColorSpace;

  return {
    floorAlbedo,
    floorBump,
    stoneAlbedo,
    stoneBump,
    crackedEmissive,
    crystalAlbedo,
    contactShadow,
    particleGlow,
    dispose: () => {
      floorAlbedo.dispose();
      floorBump.dispose();
      stoneAlbedo.dispose();
      stoneBump.dispose();
      crackedEmissive.dispose();
      crystalAlbedo.dispose();
      contactShadow.dispose();
      particleGlow.dispose();
    },
  };
}
