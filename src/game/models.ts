import * as THREE from 'three';
import {
  ARENA_RADIUS,
  ARENA_THEMES,
  INNER_DAIS_RADIUS,
  OUTER_RING_INNER,
} from './arenaLayout';
import { ProceduralTexturePack } from './textures';
import { ArenaId, DestructibleBlueprint, PowerUpKind } from './types';

export interface WizardRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  hipsGroup: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  capeGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  staffCrystal: THREE.Mesh;
  staffCrystalMat: THREE.MeshStandardMaterial;
  floatingGrimoire: THREE.Group;
  halo: THREE.Mesh;
  haloInner: THREE.Mesh;
  chargeOrb: THREE.Mesh;
  chargeOrbMat: THREE.MeshStandardMaterial;
  wardMesh: THREE.Mesh;
  wardMat: THREE.MeshPhysicalMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  robeMat: THREE.MeshStandardMaterial;
  accentClothMat: THREE.MeshStandardMaterial;
  hpBarFill: THREE.Mesh;
  hpBarFillMat: THREE.MeshBasicMaterial;
  hpBarGroup: THREE.Group;
  nameSprite: THREE.Sprite;
  walkPhase: number;
  deathProgress: number;
}

export interface WizardAnimInput {
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  onGround: boolean;
  charging: number;
  warding: boolean;
  castRecoil: number;
  hitFlash: number;
  alive: boolean;
  activeRuneHex: number;
  seed: number;
}

export interface FirstPersonHandsRig {
  root: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftRing: THREE.Mesh;
  rightRing: THREE.Mesh;
  leftGemMat: THREE.MeshStandardMaterial;
  rightGemMat: THREE.MeshStandardMaterial;
  chargeCore: THREE.Mesh;
  chargeCoreMat: THREE.MeshStandardMaterial;
  wardShield: THREE.Mesh;
  wardMat: THREE.MeshPhysicalMaterial;
}

export interface DestructibleVisual {
  blueprint: DestructibleBlueprint;
  group: THREE.Group;
  mainMaterial: THREE.MeshStandardMaterial;
  crystalRing?: THREE.Mesh;
  hitFlash: number;
  baseY: number;
}

export interface PowerUpVisual {
  id: string;
  kind: PowerUpKind;
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  baseY: number;
}

export const POWERUP_COLORS: Record<PowerUpKind, { primary: number; secondary: number; hex: string }> = {
  overdrive: { primary: 0xf97316, secondary: 0xfef08a, hex: '#f97316' },
  aegis: { primary: 0x38bdf8, secondary: 0xe0f2fe, hex: '#38bdf8' },
  aether: { primary: 0xc084fc, secondary: 0xf5d0fe, hex: '#c084fc' },
  zephyr: { primary: 0x34d399, secondary: 0xa7f3d0, hex: '#34d399' },
};

export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if (m.userData?.shared) return;
        const s = m as THREE.SpriteMaterial;
        if (s.map && s.map.userData?.disposable) {
          s.map.dispose();
        }
        m.dispose();
      });
    } else if (mat && !mat.userData?.shared) {
      const s = mat as THREE.SpriteMaterial;
      if (s.map && s.map.userData?.disposable) {
        s.map.dispose();
      }
      mat.dispose();
    }
  });
}

export interface DestructibleSharedMaterials {
  brassTrimMat: THREE.MeshStandardMaterial;
  darkCapMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createDestructibleSharedMaterials(arenaId: ArenaId): DestructibleSharedMaterials {
  const brassTrimMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'glacier' ? 0x93c5fd : arenaId === 'foundry' ? 0xd97706 : 0xcfa054,
    roughness: 0.26,
    metalness: 0.86,
  });
  brassTrimMat.userData = { shared: true };

  const darkCapMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'glacier' ? 0x1e3a5f : 0x26202e,
    roughness: 0.55,
    metalness: 0.25,
  });
  darkCapMat.userData = { shared: true };

  return {
    brassTrimMat,
    darkCapMat,
    dispose: () => {
      brassTrimMat.dispose();
      darkCapMat.dispose();
    },
  };
}

function createNameplateTexture(name: string, accentHex: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 56);

  ctx.fillStyle = 'rgba(14, 10, 22, 0.78)';
  ctx.beginPath();
  ctx.roundRect(14, 8, 228, 40, 8);
  ctx.fill();

  const hexStr = '#' + accentHex.toString(16).padStart(6, '0');
  ctx.strokeStyle = hexStr;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#fff8ee';
  ctx.font = '700 22px "Space Grotesk", "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 128, 29);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { disposable: true };
  return tex;
}

export function updateWizardNameplate(rig: WizardRig, name: string, accentHex: number): void {
  const mat = rig.nameSprite.material as THREE.SpriteMaterial;
  if (mat.map && mat.map.userData?.disposable) {
    mat.map.dispose();
  }
  mat.map = createNameplateTexture(name, accentHex);
  mat.needsUpdate = true;
  rig.accentClothMat.color.setHex(accentHex);
  rig.hpBarFillMat.color.setHex(accentHex);
}

/**
 * Builds one of the 3 selectable destructible arena environments:
 * - sanctum: Floating Hexagonal Sky Sanctum
 * - foundry: Volcanic Obsidian Foundry with magma fissures & stone bridges
 * - glacier: Crystalline Glacier Spire with elevated frost ridges & ice lanterns
 */
export function buildSanctumEnvironment(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
  arenaId: ArenaId = 'sanctum',
  precomputedCrags?: {
    count: number;
    matrices: Float32Array;
    colors: Float32Array;
  }
): { group: THREE.Group; braziers: THREE.Mesh[]; floaters: THREE.Object3D[] } {
  const theme = ARENA_THEMES[arenaId];
  const group = new THREE.Group();
  const braziers: THREE.Mesh[] = [];
  const floaters: THREE.Object3D[] = [];

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorAlbedo,
    bumpMap: textures.floorBump,
    bumpScale: arenaId === 'glacier' ? 0.04 : 0.08,
    color: theme.floorTint,
    roughness: arenaId === 'glacier' ? 0.28 : arenaId === 'foundry' ? 0.86 : 0.78,
    metalness: arenaId === 'glacier' ? 0.25 : 0.14,
  });

  const trimBrassMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'glacier' ? 0xbae6fd : arenaId === 'foundry' ? 0xc26c34 : 0xd4a459,
    roughness: 0.24,
    metalness: 0.88,
  });

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'glacier' ? 0x162b42 : arenaId === 'foundry' ? 0x171113 : 0x1e1a27,
    roughness: 0.42,
    metalness: 0.35,
  });

  const basaltMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'glacier' ? 0x223b59 : arenaId === 'foundry' ? 0x261717 : 0x2b2533,
    map: textures.stoneAlbedo,
    roughness: arenaId === 'glacier' ? 0.55 : 0.92,
    metalness: 0.06,
  });

  const sandstoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    bumpMap: textures.stoneBump,
    bumpScale: 0.12,
    color: theme.stoneTint,
    roughness: arenaId === 'glacier' ? 0.32 : 0.86,
    metalness: arenaId === 'glacier' ? 0.22 : 0.05,
  });

  // 1. Main Hexagonal Platform (grounded top at y = 0)
  const mainSlabGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 1.4, ARENA_RADIUS - 3.2, 6.5, 6);
  const mainSlab = new THREE.Mesh(mainSlabGeo, floorMat);
  mainSlab.position.y = -3.25;
  mainSlab.receiveShadow = true;
  group.add(mainSlab);

  const underRockGeo = new THREE.ConeGeometry(ARENA_RADIUS - 2.6, 22, 7);
  const underRock = new THREE.Mesh(underRockGeo, basaltMat);
  underRock.rotation.x = Math.PI;
  underRock.position.y = -17.4;
  group.add(underRock);

  const runeRingMat = new THREE.MeshStandardMaterial({
    color: arenaId === 'glacier' ? 0x93c5fd : 0xe6b96c,
    emissive: theme.runeRingEmissive,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  if (arenaId === 'foundry') {
    // Central raised volcanic anvil platform (+0.65m)
    const anvil = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 0.65, 8), obsidianMat);
    anvil.position.y = 0.325;
    anvil.receiveShadow = true;
    group.add(anvil);

    // 4 Radial Stone Causeway Bridges (+0.24m)
    const bridgeGeoX = new THREE.BoxGeometry(34, 0.24, 6.6);
    const bridgeX = new THREE.Mesh(bridgeGeoX, floorMat);
    bridgeX.position.y = 0.12;
    bridgeX.receiveShadow = true;
    group.add(bridgeX);

    const bridgeGeoZ = new THREE.BoxGeometry(6.6, 0.24, 34);
    const bridgeZ = new THREE.Mesh(bridgeGeoZ, floorMat);
    bridgeZ.position.y = 0.12;
    bridgeZ.receiveShadow = true;
    group.add(bridgeZ);

    // Glowing magma fissure strips recessed between causeways
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff4500,
      emissiveIntensity: 1.75,
      roughness: 0.4,
    });
    const quadCoords: Array<[number, number]> = [
      [-9.5, -9.5],
      [9.5, -9.5],
      [-9.5, 9.5],
      [9.5, 9.5],
    ];
    for (const [qx, qz] of quadCoords) {
      const strip = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.75, 8), magmaMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(qx, 0.03, qz);
      group.add(strip);
    }

    const anvilRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.2, 8), runeRingMat);
    anvilRing.rotation.x = -Math.PI / 2;
    anvilRing.position.y = 0.67;
    group.add(anvilRing);
  } else if (arenaId === 'glacier') {
    // Frozen Central Mirror Court (+0.18m)
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      metalness: 0.65,
    });
    const mirror = new THREE.Mesh(new THREE.CylinderGeometry(8.3, 8.7, 0.18, 12), mirrorMat);
    mirror.position.y = 0.09;
    mirror.receiveShadow = true;
    group.add(mirror);

    // Twin elevated snow/ice ridges flanking West & East (+0.78m)
    const ridgeGeo = new THREE.BoxGeometry(6.4, 0.78, 19.6);
    const leftRidge = new THREE.Mesh(ridgeGeo, sandstoneMat);
    leftRidge.position.set(-14.4, 0.39, 0);
    leftRidge.receiveShadow = true;
    group.add(leftRidge);

    const rightRidge = new THREE.Mesh(ridgeGeo, sandstoneMat);
    rightRidge.position.set(14.4, 0.39, 0);
    rightRidge.receiveShadow = true;
    group.add(rightRidge);

    const frostRing = new THREE.Mesh(new THREE.RingGeometry(6.4, 6.8, 12), runeRingMat);
    frostRing.rotation.x = -Math.PI / 2;
    frostRing.position.y = 0.2;
    group.add(frostRing);
  } else {
    // Classic Sky Sanctum Dais (+0.32m)
    const daisGeo = new THREE.CylinderGeometry(INNER_DAIS_RADIUS - 0.2, INNER_DAIS_RADIUS + 0.55, 0.32, 6);
    const dais = new THREE.Mesh(daisGeo, floorMat);
    dais.position.y = 0.16;
    dais.receiveShadow = true;
    group.add(dais);

    const runeRing = new THREE.Mesh(
      new THREE.RingGeometry(INNER_DAIS_RADIUS - 1.5, INNER_DAIS_RADIUS - 1.15, 6),
      runeRingMat
    );
    runeRing.rotation.x = -Math.PI / 2;
    runeRing.position.y = 0.34;
    group.add(runeRing);
  }

  const centerSeal = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.45, 24), runeRingMat);
  centerSeal.rotation.x = -Math.PI / 2;
  centerSeal.position.y = arenaId === 'foundry' ? 0.675 : arenaId === 'glacier' ? 0.205 : 0.342;
  group.add(centerSeal);

  // 3. Outer Promenade Raised Terrace Ring
  const outerHeight = arenaId === 'foundry' ? 0.72 : arenaId === 'glacier' ? 0.44 : 0.52;
  const outerShape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const x = Math.cos(a) * (ARENA_RADIUS + 0.8);
    const y = Math.sin(a) * (ARENA_RADIUS + 0.8);
    if (i === 0) outerShape.moveTo(x, y);
    else outerShape.lineTo(x, y);
  }
  outerShape.closePath();

  const innerHole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const x = Math.cos(a) * OUTER_RING_INNER;
    const y = Math.sin(a) * OUTER_RING_INNER;
    if (i === 0) innerHole.moveTo(x, y);
    else innerHole.lineTo(x, y);
  }
  innerHole.closePath();
  outerShape.holes.push(innerHole);

  const promenadeGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: outerHeight,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  promenadeGeo.rotateX(Math.PI / 2);
  const promenade = new THREE.Mesh(promenadeGeo, floorMat);
  promenade.position.y = outerHeight;
  promenade.receiveShadow = true;
  group.add(promenade);

  // 4. Perimeter Curbs + 6 Corner Braziers / Ice Lanterns
  for (let i = 0; i < 6; i++) {
    const a1 = (i * Math.PI) / 3 + Math.PI / 6;
    const a2 = ((i + 1) * Math.PI) / 3 + Math.PI / 6;
    const vx = Math.cos(a1) * (ARENA_RADIUS - 0.5);
    const vz = Math.sin(a1) * (ARENA_RADIUS - 0.5);

    const brazierGroup = new THREE.Group();
    brazierGroup.position.set(vx, outerHeight, vz);

    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.15, 0.7, 6), obsidianMat);
    basePlinth.position.y = 0.35;
    basePlinth.castShadow = !isSoftwareGl;
    basePlinth.receiveShadow = true;
    brazierGroup.add(basePlinth);

    const bowlStem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.1, 8), sandstoneMat);
    bowlStem.position.y = 1.2;
    bowlStem.castShadow = !isSoftwareGl;
    brazierGroup.add(bowlStem);

    const brassBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.45, 0.55, 8), trimBrassMat);
    brassBowl.position.y = 1.95;
    brazierGroup.add(brassBowl);

    const emberCoreMat = new THREE.MeshStandardMaterial({
      color: arenaId === 'glacier' ? 0xe0f2fe : 0xff9b3d,
      emissive: theme.brazierEmissive,
      emissiveIntensity: 2.3,
      roughness: 0.25,
    });
    const emberCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 1), emberCoreMat);
    emberCore.position.y = 2.45;
    brazierGroup.add(emberCore);
    braziers.push(emberCore);

    group.add(brazierGroup);

    const midX = (Math.cos(a1) + Math.cos(a2)) * 0.5 * (ARENA_RADIUS - 0.25);
    const midZ = (Math.sin(a1) + Math.sin(a2)) * 0.5 * (ARENA_RADIUS - 0.25);
    const sideLen = Math.hypot(
      (Math.cos(a2) - Math.cos(a1)) * (ARENA_RADIUS - 0.25),
      (Math.sin(a2) - Math.sin(a1)) * (ARENA_RADIUS - 0.25)
    );
    const curb = new THREE.Mesh(new THREE.BoxGeometry(sideLen - 2.4, 0.65, 0.85), sandstoneMat);
    curb.position.set(midX, outerHeight + 0.32, midZ);
    curb.rotation.y = -Math.atan2(
      Math.sin(a2) - Math.sin(a1),
      Math.cos(a2) - Math.cos(a1)
    );
    curb.castShadow = !isSoftwareGl;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // 5. Distant Horizon Cliffs / Volcanic Spires / Icebergs
  const rockGeo =
    arenaId === 'glacier'
      ? new THREE.ConeGeometry(1.1, 2.8, 5)
      : new THREE.DodecahedronGeometry(1, 0);
  const cragCount =
    precomputedCrags && precomputedCrags.count > 0 ? precomputedCrags.count : 44;
  const crags = new THREE.InstancedMesh(rockGeo, basaltMat, cragCount);
  if (
    precomputedCrags &&
    precomputedCrags.count > 0 &&
    precomputedCrags.matrices.length === cragCount * 16 &&
    precomputedCrags.colors.length === cragCount * 3
  ) {
    (crags.instanceMatrix.array as Float32Array).set(precomputedCrags.matrices);
    crags.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(precomputedCrags.colors),
      3
    );
  } else {
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < cragCount; i++) {
      const ang = (i / cragCount) * Math.PI * 2 + (i % 3) * 0.08;
      const dist = ARENA_RADIUS + 11 + (i % 5) * 9.5;
      const h = 4.5 + (i % 7) * 4.2;
      const w = 3.5 + (i % 4) * 2.2;
      dummy.position.set(
        Math.cos(ang) * dist,
        -9 + (i % 4) * 3.2,
        Math.sin(ang) * dist
      );
      dummy.rotation.set(
        arenaId === 'glacier' ? 0 : (i % 3) * 0.25,
        ang * 1.7,
        arenaId === 'glacier' ? (i % 2 === 0 ? 0.08 : -0.08) : ((i + 1) % 3) * 0.2
      );
      dummy.scale.set(w, h, w * 0.85);
      dummy.updateMatrix();
      crags.setMatrixAt(i, dummy.matrix);

      const shade = 0.72 + (i % 5) * 0.08;
      if (arenaId === 'foundry') {
        tint.setRGB(shade * 1.15, shade * 0.72, shade * 0.65);
      } else if (arenaId === 'glacier') {
        tint.setRGB(shade * 0.82, shade * 1.05, shade * 1.25);
      } else {
        tint.setRGB(shade, shade * 0.94, shade * 1.05);
      }
      crags.setColorAt(i, tint);
    }
  }
  crags.instanceMatrix.needsUpdate = true;
  if (crags.instanceColor) crags.instanceColor.needsUpdate = true;
  crags.computeBoundingSphere();
  group.add(crags);

  // 6. Distant Floating Landmark Arches / Spires
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3 + 0.12;
    const dist = 56 + (i % 2) * 14;
    const archGroup = new THREE.Group();
    archGroup.position.set(Math.cos(ang) * dist, 4 + (i % 3) * 4.5, Math.sin(ang) * dist);
    archGroup.lookAt(0, 4, 0);

    const leftCol = new THREE.Mesh(new THREE.BoxGeometry(2.4, 15, 2.4), sandstoneMat);
    leftCol.position.set(-4.6, 0, 0);
    archGroup.add(leftCol);

    const rightCol = new THREE.Mesh(new THREE.BoxGeometry(2.4, 12.5, 2.4), sandstoneMat);
    rightCol.position.set(4.6, -1.2, 0);
    archGroup.add(rightCol);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.2, 2.9), obsidianMat);
    lintel.position.set(0, 7.6, 0);
    lintel.rotation.z = i % 2 === 0 ? 0.06 : -0.05;
    archGroup.add(lintel);

    const crystalBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.5, 0),
      new THREE.MeshStandardMaterial({
        color: arenaId === 'foundry' ? 0xfdba74 : 0x67e8f9,
        emissive: theme.brazierEmissive,
        emissiveIntensity: 1.5,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    crystalBeacon.position.set(0, 11.2, 0);
    archGroup.add(crystalBeacon);

    group.add(archGroup);
    floaters.push(archGroup);
  }

  // 7. Distant Abyss / Lava Sea / Frozen Sea below
  const abyssGeo = new THREE.CircleGeometry(240, 32);
  const abyssMat = new THREE.MeshBasicMaterial({
    color: theme.abyssColor,
    transparent: true,
    opacity: arenaId === 'foundry' ? 0.94 : 0.85,
  });
  const abyss = new THREE.Mesh(abyssGeo, abyssMat);
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.y = -24;
  group.add(abyss);

  return { group, braziers, floaters };
}

/**
 * Builds a composite multi-part Destructible Architectural Block (bottom-center pivoted).
 */
export function buildDestructibleBlockMesh(
  bp: DestructibleBlueprint,
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
  arenaId: ArenaId = 'sanctum',
  sharedMats?: DestructibleSharedMaterials
): DestructibleVisual {
  const theme = ARENA_THEMES[arenaId];
  const group = new THREE.Group();
  group.position.set(bp.x, bp.y, bp.z);
  group.rotation.y = bp.rotY;

  const isBastion = bp.kind === 'bastion';
  const isObelisk = bp.kind === 'obelisk';

  const mainMaterial = new THREE.MeshStandardMaterial({
    map: isObelisk ? textures.crystalAlbedo : textures.stoneAlbedo,
    bumpMap: textures.stoneBump,
    bumpScale: isObelisk ? 0.04 : arenaId === 'glacier' ? 0.07 : 0.14,
    color: isBastion ? theme.bastionTint : isObelisk ? theme.obeliskTint : theme.stoneTint,
    emissive: new THREE.Color(isObelisk ? theme.obeliskEmissive : arenaId === 'glacier' ? 0x38bdf8 : 0xff6422),
    emissiveMap: isObelisk ? null : textures.crackedEmissive,
    emissiveIntensity: isObelisk ? 0.78 : 0.0,
    roughness: isObelisk ? 0.22 : arenaId === 'glacier' ? 0.28 : 0.84,
    metalness: isObelisk ? 0.45 : arenaId === 'glacier' ? 0.22 : 0.08,
  });

  const brassTrimMat =
    sharedMats?.brassTrimMat ??
    new THREE.MeshStandardMaterial({
      color: arenaId === 'glacier' ? 0x93c5fd : arenaId === 'foundry' ? 0xd97706 : 0xcfa054,
      roughness: 0.26,
      metalness: 0.86,
    });

  const darkCapMat =
    sharedMats?.darkCapMat ??
    new THREE.MeshStandardMaterial({
      color: arenaId === 'glacier' ? 0x1e3a5f : 0x26202e,
      roughness: 0.55,
      metalness: 0.25,
    });

  let crystalRing: THREE.Mesh | undefined;

  if (bp.kind === 'pillar') {
    const sides = arenaId === 'glacier' ? 6 : 10;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(bp.width * 0.43, bp.width * 0.46, bp.height - 0.28, sides),
      mainMaterial
    );
    shaft.position.y = bp.height * 0.5;
    shaft.castShadow = !isSoftwareGl;
    shaft.receiveShadow = true;
    group.add(shaft);

    const lowerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(bp.width * 0.52, bp.width * 0.54, 0.18, 8),
      darkCapMat
    );
    lowerRing.position.y = 0.09;
    lowerRing.receiveShadow = true;
    group.add(lowerRing);

    const upperCapital = new THREE.Mesh(
      new THREE.CylinderGeometry(bp.width * 0.55, bp.width * 0.48, 0.2, 8),
      brassTrimMat
    );
    upperCapital.position.y = bp.height - 0.1;
    group.add(upperCapital);
  } else if (bp.kind === 'obelisk') {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.9, 0.75, 6), darkCapMat);
    plinth.position.y = 0.375;
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = true;
    group.add(plinth);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.56, bp.height - 0.95, 6),
      mainMaterial
    );
    spire.position.y = 0.75 + (bp.height - 0.95) * 0.5;
    spire.castShadow = !isSoftwareGl;
    group.add(spire);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 6), mainMaterial);
    tip.position.y = bp.height - 0.05;
    group.add(tip);

    crystalRing = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.06, 8, 20), brassTrimMat);
    crystalRing.position.y = bp.height * 0.62;
    group.add(crystalRing);
  } else {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(bp.width, bp.height - 0.18, bp.depth),
      mainMaterial
    );
    body.position.y = (bp.height - 0.18) * 0.5;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    group.add(body);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(bp.width + 0.14, 0.2, bp.depth + 0.12),
      isBastion ? brassTrimMat : darkCapMat
    );
    cap.position.y = bp.height - 0.1;
    cap.castShadow = !isSoftwareGl;
    group.add(cap);

    const leftClamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, bp.height * 0.72, bp.depth + 0.08),
      brassTrimMat
    );
    leftClamp.position.set(-bp.width * 0.44, bp.height * 0.45, 0);
    group.add(leftClamp);

    const rightClamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, bp.height * 0.72, bp.depth + 0.08),
      brassTrimMat
    );
    rightClamp.position.set(bp.width * 0.44, bp.height * 0.45, 0);
    group.add(rightClamp);
  }

  return {
    blueprint: bp,
    group,
    mainMaterial,
    crystalRing,
    hitFlash: 0,
    baseY: bp.y,
  };
}

/**
 * Floating 3D Power-Up Relic Pedestal + Rotating Crystal Model.
 */
export function buildPowerUpRelicMesh(
  id: string,
  kind: PowerUpKind,
  x: number,
  y: number,
  z: number
): PowerUpVisual {
  const palette = POWERUP_COLORS[kind];
  const group = new THREE.Group();
  group.position.set(x, y, z);

  // Glowing floor rune ring
  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.12, 18),
    new THREE.MeshBasicMaterial({
      color: palette.primary,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.05;
  group.add(padRing);

  // Inner floating crystal core
  const coreGeo =
    kind === 'aegis'
      ? new THREE.OctahedronGeometry(0.46, 0)
      : kind === 'overdrive'
      ? new THREE.IcosahedronGeometry(0.44, 0)
      : kind === 'aether'
      ? new THREE.ConeGeometry(0.38, 0.92, 6)
      : new THREE.DodecahedronGeometry(0.42, 0);

  const coreMat = new THREE.MeshStandardMaterial({
    color: palette.secondary,
    emissive: palette.primary,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    metalness: 0.45,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 1.35;
  group.add(core);

  // Orbiting arcane halo ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.05, 8, 20),
    new THREE.MeshBasicMaterial({
      color: palette.secondary,
      transparent: true,
      opacity: 0.85,
    })
  );
  ring.position.y = 1.35;
  group.add(ring);

  return { id, kind, group, core, ring, baseY: y };
}

/**
 * Articulated multi-part 3D Wizard Avatar:
 * - Sculpted pleated robe, embroidered front tabard, waist sash & glowing belt buckle
 * - Articulated legs/boots peeking beneath the robe hem during stride
 * - Layered shoulder mantle, dual-plate brass pauldrons, and flowing 3-panel cape
 * - Hooded cowl with collar, brow crest, and glowing visor eyes (pitch-tracked)
 * - Dual counter-rotating runic halos + orbiting floating Grimoire spellbook
 * - Shoulder-pivoted arms: left arcane focus gauntlet + right composite Arcane Staff with floating crystal
 * - Optional isLocalPlayer flag hides overhead HP/nameplate for clean 3rd-person view
 */
export function buildWizardRig(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
  accentHex = 0xe11d48,
  nameLabel = 'Wizard',
  isLocalPlayer = false
): WizardRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.05, 2.05),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  const robeMat = new THREE.MeshStandardMaterial({
    color: 0x201931,
    roughness: 0.84,
    metalness: 0.1,
  });

  const innerClothMat = new THREE.MeshStandardMaterial({
    color: 0x130e1f,
    roughness: 0.9,
    metalness: 0.06,
  });

  const accentClothMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.58,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a857,
    roughness: 0.22,
    metalness: 0.9,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2419,
    roughness: 0.72,
    metalness: 0.12,
  });

  const hipsGroup = new THREE.Group();
  bodyGroup.add(hipsGroup);

  // Articulated Boots / Lower Stride Limbs (visible beneath robe hem when running/jumping)
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.19, 0.66, 0);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.075, 0.52, 8),
      innerClothMat
    );
    shin.position.y = -0.26;
    leg.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.28), innerClothMat);
    boot.position.set(0, -0.56, 0.05);
    leg.add(boot);

    const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.1), brassMat);
    toeCap.position.set(0, -0.59, 0.17);
    leg.add(toeCap);

    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hipsGroup.add(leftLeg, rightLeg);

  // Lower flared pleated robe skirt attached to hips
  const skirtPoints = [
    new THREE.Vector2(0.56, 0.12),
    new THREE.Vector2(0.49, 0.44),
    new THREE.Vector2(0.39, 0.78),
    new THREE.Vector2(0.32, 1.02),
  ];
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPoints, 16), robeMat);
  skirt.castShadow = !isSoftwareGl;
  skirt.receiveShadow = true;
  hipsGroup.add(skirt);

  // Articulated Torso Group (pivots at waist y = 1.02 for forward sprint lean & strafe bank)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 1.02, 0);
  hipsGroup.add(torsoGroup);

  const chestPoints = [
    new THREE.Vector2(0.31, 0.0),
    new THREE.Vector2(0.36, 0.22),
    new THREE.Vector2(0.43, 0.46),
    new THREE.Vector2(0.27, 0.6),
  ];
  const chest = new THREE.Mesh(new THREE.LatheGeometry(chestPoints, 14), robeMat);
  chest.castShadow = !isSoftwareGl;
  chest.receiveShadow = true;
  torsoGroup.add(chest);

  // Embroidered front tabard sash hanging from waist & chest
  const tabard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.045), accentClothMat);
  tabard.position.set(0, -0.16, 0.34);
  tabard.rotation.x = -0.14;
  torsoGroup.add(tabard);

  const chestSash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.06), accentClothMat);
  chestSash.position.set(0, 0.26, 0.34);
  chestSash.rotation.x = 0.16;
  torsoGroup.add(chestSash);

  // Ornate brass waist belt + glowing rune buckle
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.046, 8, 18), brassMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.03;
  torsoGroup.add(belt);

  const staffCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: accentHex,
    emissiveIntensity: 2.5,
    roughness: 0.15,
    metalness: 0.2,
  });

  const buckleGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), staffCrystalMat);
  buckleGem.position.set(0, 0.04, 0.36);
  torsoGroup.add(buckleGem);

  // Layered Shoulder Mantle
  const mantle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.56, 0.46, 12, 1, true),
    accentClothMat
  );
  mantle.position.y = 0.39;
  torsoGroup.add(mantle);

  // Sculpted Dual-Plate Shoulder Pauldrons
  const buildPauldron = (side: -1 | 1) => {
    const p = new THREE.Group();
    p.position.set(side * 0.45, 0.52, 0);
    p.rotation.z = side * -0.26;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.38), brassMat);
    p.add(upper);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.3), robeMat);
    rim.position.set(side * 0.06, -0.09, 0);
    p.add(rim);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 5), brassMat);
    spike.position.set(side * 0.11, 0.1, 0);
    spike.rotation.z = side * -0.35;
    p.add(spike);
    return p;
  };
  torsoGroup.add(buildPauldron(-1), buildPauldron(1));

  // Flowing 3-Panel Articulated Cape (pivots at back shoulders)
  const capeGroup = new THREE.Group();
  capeGroup.position.set(0, 0.52, -0.24);
  const capeCenter = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.18, 0.045), accentClothMat);
  capeCenter.position.set(0, -0.58, -0.04);
  capeCenter.castShadow = !isSoftwareGl;
  capeGroup.add(capeCenter);

  const capeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.06, 0.04), robeMat);
  capeLeft.position.set(-0.32, -0.54, -0.01);
  capeLeft.rotation.y = 0.22;
  capeLeft.rotation.z = -0.06;
  capeGroup.add(capeLeft);

  const capeRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.06, 0.04), robeMat);
  capeRight.position.set(0.32, -0.54, -0.01);
  capeRight.rotation.y = -0.22;
  capeRight.rotation.z = 0.06;
  capeGroup.add(capeRight);

  const capeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.055), brassMat);
  capeTrim.position.set(0, -1.14, -0.045);
  capeGroup.add(capeTrim);
  torsoGroup.add(capeGroup);

  // Articulated Hooded Head Group (pivots at neck y = 0.66)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.66, 0.02);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.16, 10), brassMat);
  collar.position.y = -0.02;
  headGroup.add(collar);

  const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 10), robeMat);
  cowl.position.set(0, 0.18, -0.03);
  cowl.rotation.x = -0.22;
  cowl.castShadow = !isSoftwareGl;
  headGroup.add(cowl);

  const hoodTrim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 14), brassMat);
  hoodTrim.position.set(0, 0.08, 0.12);
  hoodTrim.rotation.x = 0.25;
  headGroup.add(hoodTrim);

  const browCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), brassMat);
  browCrest.position.set(0, 0.24, 0.22);
  headGroup.add(browCrest);

  const faceMask = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x09070f, roughness: 0.92 })
  );
  faceMask.position.set(0, 0.06, 0.06);
  headGroup.add(faceMask);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd27d,
    emissive: 0xff822e,
    emissiveIntensity: 2.8,
    roughness: 0.2,
  });
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.03, 0.04), eyeMat);
  leftEye.position.set(-0.072, 0.085, 0.22);
  leftEye.rotation.z = -0.14;
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.03, 0.04), eyeMat);
  rightEye.position.set(0.072, 0.085, 0.22);
  rightEye.rotation.z = 0.14;
  headGroup.add(rightEye);
  torsoGroup.add(headGroup);

  // Dual Counter-Rotating Runic Halo behind Upper Back
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.028, 8, 28), brassMat);
  halo.position.set(0, 0.72, -0.34);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), staffCrystalMat);
    node.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0);
    halo.add(node);
  }
  torsoGroup.add(halo);

  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.018, 6, 18), brassMat);
  haloInner.position.set(0, 0.72, -0.32);
  torsoGroup.add(haloInner);

  // Orbiting Floating Grimoire near Left Hip
  const floatingGrimoire = new THREE.Group();
  floatingGrimoire.position.set(-0.62, 0.18, 0.22);
  const coverMat = new THREE.MeshStandardMaterial({
    color: 0x3b1d2e,
    roughness: 0.65,
    metalness: 0.25,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xf7ecd6,
    emissive: 0xd4a459,
    emissiveIntensity: 0.28,
    roughness: 0.85,
  });
  const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.028), coverMat);
  leftPage.position.set(-0.075, 0, 0);
  leftPage.rotation.y = 0.32;
  const rightPage = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.028), coverMat);
  rightPage.position.set(0.075, 0, 0);
  rightPage.rotation.y = -0.32;
  const innerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.022), pageMat);
  innerGlow.position.z = 0.018;
  floatingGrimoire.add(leftPage, rightPage, innerGlow);
  torsoGroup.add(floatingGrimoire);

  // Articulated Left Arm (Arcane Gauntlet & Floating Rune Focus)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.46, 0.44, 0.02);

  const leftSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.115, 0.34, 8),
    robeMat
  );
  leftSleeve.position.set(-0.02, -0.17, 0.06);
  leftSleeve.rotation.x = 0.32;
  leftArm.add(leftSleeve);

  const leftHand = new THREE.Group();
  leftHand.position.set(-0.04, -0.32, 0.24);
  const leftCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.22, 8), brassMat);
  leftCuff.rotation.x = Math.PI / 2;
  leftHand.add(leftCuff);
  const leftFocus = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), staffCrystalMat);
  leftFocus.position.set(0, 0.04, 0.18);
  leftHand.add(leftFocus);
  leftArm.add(leftHand);
  torsoGroup.add(leftArm);

  // Articulated Right Arm + Composite Arcane Staff
  const rightArm = new THREE.Group();
  rightArm.position.set(0.46, 0.44, 0.02);

  const rightSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.115, 0.34, 8),
    robeMat
  );
  rightSleeve.position.set(0.02, -0.17, 0.06);
  rightSleeve.rotation.x = 0.32;
  rightArm.add(rightSleeve);

  const rightHand = new THREE.Group();
  rightHand.position.set(0.04, -0.32, 0.24);
  const rightCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.22, 8), brassMat);
  rightCuff.rotation.x = Math.PI / 2;
  rightHand.add(rightCuff);

  // Arcane Staff held upright-forward in right gauntlet
  const staffGroup = new THREE.Group();
  staffGroup.position.set(0.04, 0.04, 0.16);
  staffGroup.rotation.x = 0.28;

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 1.72, 8), woodMat);
  shaft.position.y = 0.12;
  shaft.castShadow = !isSoftwareGl;
  staffGroup.add(shaft);

  const lowerFerrule = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.16, 6), brassMat);
  lowerFerrule.rotation.x = Math.PI;
  lowerFerrule.position.y = -0.8;
  staffGroup.add(lowerFerrule);

  const upperCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.036, 0.14, 8), brassMat);
  upperCollar.position.y = 0.94;
  staffGroup.add(upperCollar);

  const crescent = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.024, 6, 14, Math.PI * 1.45),
    brassMat
  );
  crescent.position.y = 1.12;
  crescent.rotation.z = -Math.PI * 0.22;
  staffGroup.add(crescent);

  const staffCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), staffCrystalMat);
  staffCrystal.position.y = 1.15;
  staffCrystal.scale.set(0.85, 1.45, 0.85);
  staffGroup.add(staffCrystal);

  rightHand.add(staffGroup);
  rightArm.add(rightHand);
  torsoGroup.add(rightArm);

  // Spell Channeling Orb between hands
  const chargeOrbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xff642e,
    emissiveIntensity: 2.8,
    roughness: 0.15,
    transparent: true,
    opacity: 0.92,
  });
  const chargeOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), chargeOrbMat);
  chargeOrb.position.set(0, 0.3, 0.72);
  chargeOrb.visible = false;
  torsoGroup.add(chargeOrb);

  // Hexagonal Arcane Ward Barrier
  const wardMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.2,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wardMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 1.8, 6, 1, true),
    wardMat
  );
  wardMesh.position.y = 1.12;
  wardMesh.visible = false;
  bodyGroup.add(wardMesh);

  // Floating Diegetic Health Bar + Nameplate (hidden on local 3rd-person wizard)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.58, 0);
  const bgMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x120e1a, side: THREE.DoubleSide })
  );
  hpBarGroup.add(bgMesh);

  const hpBarFillMat = new THREE.MeshBasicMaterial({ color: accentHex, side: THREE.DoubleSide });
  const hpBarFill = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.08), hpBarFillMat);
  hpBarFill.position.z = 0.005;
  hpBarGroup.add(hpBarFill);
  hpBarGroup.visible = !isLocalPlayer;
  root.add(hpBarGroup);

  const nameSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createNameplateTexture(nameLabel, accentHex),
      transparent: true,
      depthWrite: false,
    })
  );
  nameSprite.position.set(0, 2.92, 0);
  nameSprite.scale.set(1.65, 0.36, 1);
  nameSprite.visible = !isLocalPlayer;
  root.add(nameSprite);

  return {
    root,
    bodyGroup,
    hipsGroup,
    torsoGroup,
    headGroup,
    capeGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    leftHand,
    rightHand,
    staffCrystal,
    staffCrystalMat,
    floatingGrimoire,
    halo,
    haloInner,
    chargeOrb,
    chargeOrbMat,
    wardMesh,
    wardMat,
    eyeMat,
    robeMat,
    accentClothMat,
    hpBarFill,
    hpBarFillMat,
    hpBarGroup,
    nameSprite,
    walkPhase: 0,
    deathProgress: 0,
  };
}

/**
 * Shared procedural locomotion & combat animation driver for BOTH remote wizards
 * and the local player's 3rd-person wizard rig (zero per-frame heap allocations).
 */
export function animateWizardRig(
  rig: WizardRig,
  input: WizardAnimInput,
  elapsed: number,
  dt: number
): void {
  rig.bodyGroup.rotation.y = input.yaw;

  // Handle death collapse smoothly if eliminated
  if (!input.alive) {
    rig.deathProgress = Math.min(1, rig.deathProgress + dt * 3.8);
    const p = rig.deathProgress;
    rig.hipsGroup.rotation.x = p * 1.45;
    rig.hipsGroup.position.y = -p * 0.48;
    rig.chargeOrb.visible = false;
    rig.wardMesh.visible = false;
    return;
  }
  rig.deathProgress = 0;
  rig.hipsGroup.rotation.x = THREE.MathUtils.damp(rig.hipsGroup.rotation.x, 0, 14, dt);

  // Decompose world horizontal velocity into wizard-local forward (+Z) & right (+X)
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);
  const fwdSpeed = input.vx * sinY + input.vz * cosY;
  const strafeSpeed = input.vx * cosY - input.vz * sinY;
  const horizSpeed = Math.hypot(input.vx, input.vz);
  const speedNorm = Math.min(1.25, horizSpeed / 8.5);

  if (input.onGround && horizSpeed > 0.25) {
    rig.walkPhase += dt * (4.8 + horizSpeed * 1.05);
  }

  const strideSin = Math.sin(rig.walkPhase);
  const strideCos = Math.cos(rig.walkPhase);
  const idleBreath = Math.sin(elapsed * 2.8 + input.seed);

  // Hips vertical bob / airborne tuck
  const targetHipsY = input.onGround
    ? Math.abs(strideSin) * 0.075 * speedNorm + idleBreath * 0.025
    : 0.08 + THREE.MathUtils.clamp(input.vy * 0.015, -0.06, 0.14);
  rig.hipsGroup.position.y = THREE.MathUtils.damp(rig.hipsGroup.position.y, targetHipsY, 14, dt);

  // Leg stride & airborne pose
  const targetLeftLegX = input.onGround
    ? strideSin * 0.52 * speedNorm
    : 0.28 + THREE.MathUtils.clamp(-input.vy * 0.03, -0.25, 0.35);
  const targetRightLegX = input.onGround
    ? -strideSin * 0.52 * speedNorm
    : -0.22 + THREE.MathUtils.clamp(-input.vy * 0.03, -0.25, 0.35);
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLegX, 14, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLegX, 14, dt);

  // Torso sprint lean, strafe bank, cast kickback & hit stagger
  const hitTilt = input.hitFlash > 0 ? -input.hitFlash * 1.2 : 0;
  const targetTorsoX =
    THREE.MathUtils.clamp(fwdSpeed / 9, -1, 1) * 0.16 -
    input.castRecoil * 0.24 +
    hitTilt +
    (input.warding ? -0.08 : 0);
  const targetTorsoZ = THREE.MathUtils.clamp(strafeSpeed / 9, -1, 1) * 0.14;
  const targetTorsoY = input.onGround ? strideCos * 0.08 * speedNorm : 0;
  rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, targetTorsoX, 12, dt);
  rig.torsoGroup.rotation.z = THREE.MathUtils.damp(rig.torsoGroup.rotation.z, targetTorsoZ, 12, dt);
  rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, targetTorsoY, 12, dt);

  // Cape billow trails behind velocity & lifts while falling/jumping
  const capeLift =
    0.1 +
    Math.min(0.68, speedNorm * 0.45) +
    (!input.onGround ? THREE.MathUtils.clamp(-input.vy * 0.045, -0.05, 0.48) : 0) +
    Math.sin(elapsed * 5.2 + input.seed) * (0.04 + speedNorm * 0.06);
  rig.capeGroup.rotation.x = THREE.MathUtils.damp(rig.capeGroup.rotation.x, capeLift, 10, dt);

  // Head pitch tracking
  const targetHeadX = THREE.MathUtils.clamp(-input.pitch * 0.55, -0.45, 0.45) + idleBreath * 0.025;
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadX, 14, dt);

  // Dual counter-rotating halo rings & orbiting grimoire
  rig.halo.rotation.z += dt * (1.35 + input.charging * 4.5);
  rig.haloInner.rotation.z -= dt * (2.1 + input.charging * 6.0);
  rig.floatingGrimoire.position.y = 0.18 + Math.sin(elapsed * 3.4 + input.seed) * 0.085;
  rig.floatingGrimoire.rotation.y = Math.sin(elapsed * 1.9 + input.seed) * 0.24 + 0.35;
  rig.floatingGrimoire.rotation.z = Math.cos(elapsed * 2.3 + input.seed) * 0.08;

  // Staff crystal spin & active elemental rune glow
  rig.staffCrystal.rotation.y += dt * (2.8 + input.charging * 6.0);
  rig.staffCrystalMat.emissive.setHex(input.activeRuneHex);

  // Articulated Arms (idle swing, charge channeling, cast thrust, ward brace)
  let targetLeftArmX = -0.18 - strideSin * 0.28 * speedNorm + idleBreath * 0.04;
  let targetLeftArmZ = 0.14;
  let targetRightArmX = -0.22 + strideSin * 0.22 * speedNorm - idleBreath * 0.04;
  let targetRightArmZ = -0.14;

  if (input.warding) {
    targetLeftArmX = -1.25;
    targetLeftArmZ = -0.42;
    targetRightArmX = -0.55;
  } else if (input.charging > 0.02) {
    targetLeftArmX = -0.95 - input.charging * 0.35;
    targetLeftArmZ = -0.32 * input.charging;
    targetRightArmX = -1.05 - input.charging * 0.35;
    targetRightArmZ = 0.32 * input.charging;
  } else if (input.castRecoil > 0.02) {
    targetRightArmX = -1.45 * Math.min(1, input.castRecoil * 3.2);
    targetLeftArmX = -0.65 * Math.min(1, input.castRecoil * 2.5);
  }

  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, 16, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, 14, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, 18, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, 14, dt);

  // Charge Orb
  if (input.charging > 0.02) {
    rig.chargeOrb.visible = true;
    rig.chargeOrb.scale.setScalar(0.32 + input.charging * 1.15);
    rig.chargeOrb.rotation.y += dt * 8;
    rig.chargeOrb.rotation.x += dt * 5;
    rig.chargeOrbMat.emissive.setHex(input.activeRuneHex);
  } else {
    rig.chargeOrb.visible = false;
  }

  // Ward Barrier
  rig.wardMesh.visible = input.warding;
  if (input.warding) {
    rig.wardMesh.rotation.y += dt * 2.6;
  }

  // Hit Flash Feedback
  if (input.hitFlash > 0) {
    rig.robeMat.emissive.setHex(0xff5533);
    rig.robeMat.emissiveIntensity = input.hitFlash * 5.0;
  } else {
    rig.robeMat.emissiveIntensity = 0;
  }
}

/**
 * First-Person Dual Arcane Gauntlets Viewmodel mounted to Camera.
 */
export function buildFirstPersonHands(): FirstPersonHandsRig {
  const root = new THREE.Group();

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x1d1729,
    roughness: 0.45,
    metalness: 0.42,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe0b261,
    roughness: 0.2,
    metalness: 0.92,
  });

  const leftGemMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xff642e,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const rightGemMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeab308,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const buildGauntlet = (side: -1 | 1, gemMat: THREE.MeshStandardMaterial) => {
    const g = new THREE.Group();
    g.position.set(side * 0.44, -0.34, -0.68);
    g.rotation.set(0.24, side * -0.26, side * 0.16);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.088, 0.36, 8), obsidianMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.z = 0.16;
    g.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.015, 8, 16), goldMat);
    cuff.position.z = 0.04;
    g.add(cuff);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.14), obsidianMat);
    palm.position.set(0, 0.01, -0.06);
    g.add(palm);

    for (let f = -1; f <= 1; f++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.11), goldMat);
      finger.position.set(f * 0.036, 0.025 + (f === 0 ? 0.01 : 0), -0.155);
      finger.rotation.x = 0.22;
      g.add(finger);
    }

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), gemMat);
    gem.position.set(side * -0.05, 0.08, -0.11);
    g.add(gem);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.008, 6, 20), goldMat);
    ring.position.set(0, 0.02, -0.03);
    g.add(ring);

    return { g, ring };
  };

  const left = buildGauntlet(-1, leftGemMat);
  const right = buildGauntlet(1, rightGemMat);
  root.add(left.g, right.g);

  const chargeCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xff642e,
    emissiveIntensity: 3.0,
    roughness: 0.1,
    transparent: true,
    opacity: 0.9,
  });
  const chargeCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), chargeCoreMat);
  chargeCore.position.set(0, -0.18, -0.78);
  chargeCore.visible = false;
  root.add(chargeCore);

  const wardMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wardShield = new THREE.Mesh(new THREE.CircleGeometry(0.58, 6), wardMat);
  wardShield.position.set(0, -0.02, -0.72);
  wardShield.renderOrder = 10;
  wardShield.visible = false;
  root.add(wardShield);

  return {
    root,
    leftHand: left.g,
    rightHand: right.g,
    leftRing: left.ring,
    rightRing: right.ring,
    leftGemMat,
    rightGemMat,
    chargeCore,
    chargeCoreMat,
    wardShield,
    wardMat,
  };
}
