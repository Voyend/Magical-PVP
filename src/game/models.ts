import * as THREE from 'three';
import {
  ARENA_RADIUS,
  INNER_DAIS_RADIUS,
  OUTER_RING_INNER,
} from './arenaLayout';
import { ProceduralTexturePack } from './textures';
import { DestructibleBlueprint } from './types';

export interface WizardRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  halo: THREE.Mesh;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  chargeOrb: THREE.Mesh;
  chargeOrbMat: THREE.MeshStandardMaterial;
  wardMesh: THREE.Mesh;
  wardMat: THREE.MeshPhysicalMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  robeMat: THREE.MeshStandardMaterial;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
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

/**
 * Builds the floating hexagonal Sky-Sanctum arena + natural cliff/ruin horizon perimeter.
 */
export function buildSanctumEnvironment(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean
): { group: THREE.Group; braziers: THREE.Mesh[]; floaters: THREE.Object3D[] } {
  const group = new THREE.Group();
  const braziers: THREE.Mesh[] = [];
  const floaters: THREE.Object3D[] = [];

  // Shared PBR materials with clear roughness/metalness contrast
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorAlbedo,
    bumpMap: textures.floorBump,
    bumpScale: 0.08,
    roughness: 0.78,
    metalness: 0.14,
  });

  const trimBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a459,
    roughness: 0.24,
    metalness: 0.88,
  });

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x1e1a27,
    roughness: 0.42,
    metalness: 0.35,
  });

  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x2b2533,
    map: textures.stoneAlbedo,
    roughness: 0.92,
    metalness: 0.06,
  });

  const sandstoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneAlbedo,
    bumpMap: textures.stoneBump,
    bumpScale: 0.12,
    color: 0xb7a392,
    roughness: 0.86,
    metalness: 0.05,
  });

  // 1. Main Hexagonal Sanctum Platform (grounded top at y = 0)
  const mainSlabGeo = new THREE.CylinderGeometry(ARENA_RADIUS + 1.4, ARENA_RADIUS - 3.2, 6.5, 6);
  const mainSlab = new THREE.Mesh(mainSlabGeo, floorMat);
  mainSlab.position.y = -3.25;
  mainSlab.receiveShadow = true;
  group.add(mainSlab);

  // Under-island tapered rocky spire
  const underRockGeo = new THREE.ConeGeometry(ARENA_RADIUS - 2.6, 22, 7);
  const underRock = new THREE.Mesh(underRockGeo, basaltMat);
  underRock.rotation.x = Math.PI;
  underRock.position.y = -17.4;
  group.add(underRock);

  // 2. Central Raised Rune Dais (y = 0 to 0.32)
  const daisGeo = new THREE.CylinderGeometry(INNER_DAIS_RADIUS - 0.2, INNER_DAIS_RADIUS + 0.55, 0.32, 6);
  const dais = new THREE.Mesh(daisGeo, floorMat);
  dais.position.y = 0.16;
  dais.receiveShadow = true;
  group.add(dais);

  // Glowing brass & arcane inlaid rune ring on central dais (offset +0.025 to avoid z-fighting)
  const runeRingGeo = new THREE.RingGeometry(INNER_DAIS_RADIUS - 1.5, INNER_DAIS_RADIUS - 1.15, 6);
  const runeRingMat = new THREE.MeshStandardMaterial({
    color: 0xe6b96c,
    emissive: 0xd98a2b,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const runeRing = new THREE.Mesh(runeRingGeo, runeRingMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.y = 0.34;
  group.add(runeRing);

  const centerSealGeo = new THREE.RingGeometry(2.1, 2.45, 24);
  const centerSeal = new THREE.Mesh(centerSealGeo, runeRingMat);
  centerSeal.rotation.x = -Math.PI / 2;
  centerSeal.position.y = 0.342;
  group.add(centerSeal);

  // 3. Outer Promenade Raised Terrace Ring (y = 0 to 0.52)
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
    depth: 0.52,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  promenadeGeo.rotateX(Math.PI / 2);
  const promenade = new THREE.Mesh(promenadeGeo, floorMat);
  promenade.position.y = 0.52;
  promenade.receiveShadow = true;
  group.add(promenade);

  // 4. Perimeter Stone Rim Curbs + 6 Ornate Corner Braziers (open sky sightlines!)
  for (let i = 0; i < 6; i++) {
    const a1 = (i * Math.PI) / 3 + Math.PI / 6;
    const a2 = ((i + 1) * Math.PI) / 3 + Math.PI / 6;
    const vx = Math.cos(a1) * (ARENA_RADIUS - 0.5);
    const vz = Math.sin(a1) * (ARENA_RADIUS - 0.5);

    // Composite Corner Brazier Pedestal (4 parts)
    const brazierGroup = new THREE.Group();
    brazierGroup.position.set(vx, 0.52, vz);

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
      color: 0xff9b3d,
      emissive: 0xff5a1f,
      emissiveIntensity: 2.2,
      roughness: 0.3,
    });
    const emberCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 1), emberCoreMat);
    emberCore.position.y = 2.45;
    brazierGroup.add(emberCore);
    braziers.push(emberCore);

    group.add(brazierGroup);

    // Low decorative scalloped edge curb between vertices (height 0.75m so horizon stays wide open)
    const midX = (Math.cos(a1) + Math.cos(a2)) * 0.5 * (ARENA_RADIUS - 0.25);
    const midZ = (Math.sin(a1) + Math.sin(a2)) * 0.5 * (ARENA_RADIUS - 0.25);
    const sideLen = Math.hypot(
      (Math.cos(a2) - Math.cos(a1)) * (ARENA_RADIUS - 0.25),
      (Math.sin(a2) - Math.sin(a1)) * (ARENA_RADIUS - 0.25)
    );
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(sideLen - 2.4, 0.65, 0.85),
      sandstoneMat
    );
    curb.position.set(midX, 0.84, midZ);
    curb.rotation.y = -Math.atan2(
      Math.sin(a2) - Math.sin(a1),
      Math.cos(a2) - Math.cos(a1)
    );
    curb.castShadow = !isSoftwareGl;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // 5. Natural Outdoor Horizon: Instanced Jagged Basalt Cliff Crags & Distant Floating Sanctum Ruins
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const cragCount = 44;
  const crags = new THREE.InstancedMesh(rockGeo, basaltMat, cragCount);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < cragCount; i++) {
    const ang = (i / cragCount) * Math.PI * 2 + (i % 3) * 0.08;
    const dist = ARENA_RADIUS + 11 + (i % 5) * 9.5;
    const h = 4 + (i % 7) * 3.8;
    const w = 3.5 + (i % 4) * 2.2;
    dummy.position.set(
      Math.cos(ang) * dist,
      -9 + (i % 4) * 3.2,
      Math.sin(ang) * dist
    );
    dummy.rotation.set((i % 3) * 0.25, ang * 1.7, ((i + 1) % 3) * 0.2);
    dummy.scale.set(w, h, w * 0.85);
    dummy.updateMatrix();
    crags.setMatrixAt(i, dummy.matrix);

    const shade = 0.72 + (i % 5) * 0.08;
    tint.setRGB(shade, shade * 0.94, shade * 1.05);
    crags.setColorAt(i, tint);
  }
  crags.instanceMatrix.needsUpdate = true;
  if (crags.instanceColor) crags.instanceColor.needsUpdate = true;
  crags.computeBoundingSphere();
  group.add(crags);

  // 6. Distant Floating Shattered Aqueduct Arches & Monoliths (composite 3-part silhouettes)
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
        color: 0x67e8f9,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    crystalBeacon.position.set(0, 11.2, 0);
    archGroup.add(crystalBeacon);

    group.add(archGroup);
    floaters.push(archGroup);
  }

  // 7. Distant Horizon Glow Sea / Cloud Mist Floor far below the floating sanctum
  const abyssGeo = new THREE.CircleGeometry(240, 32);
  const abyssMat = new THREE.MeshBasicMaterial({
    color: 0x221b30,
    transparent: true,
    opacity: 0.85,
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
  isSoftwareGl: boolean
): DestructibleVisual {
  const group = new THREE.Group();
  group.position.set(bp.x, bp.y, bp.z);
  group.rotation.y = bp.rotY;

  const isBastion = bp.kind === 'bastion';
  const isObelisk = bp.kind === 'obelisk';

  const mainMaterial = new THREE.MeshStandardMaterial({
    map: isObelisk ? textures.crystalAlbedo : textures.stoneAlbedo,
    bumpMap: textures.stoneBump,
    bumpScale: isObelisk ? 0.04 : 0.14,
    color: isBastion ? 0xd29c54 : isObelisk ? 0x99e9ff : 0xb5a394,
    emissive: new THREE.Color(isObelisk ? 0x1b6ca8 : 0xff6422),
    emissiveMap: isObelisk ? null : textures.crackedEmissive,
    emissiveIntensity: isObelisk ? 0.75 : 0.0,
    roughness: isObelisk ? 0.22 : 0.84,
    metalness: isObelisk ? 0.45 : 0.08,
  });

  const brassTrimMat = new THREE.MeshStandardMaterial({
    color: 0xcfa054,
    roughness: 0.26,
    metalness: 0.86,
  });

  const darkCapMat = new THREE.MeshStandardMaterial({
    color: 0x26202e,
    roughness: 0.55,
    metalness: 0.25,
  });

  let crystalRing: THREE.Mesh | undefined;

  if (bp.kind === 'pillar') {
    // Composite fluted column drum (3 distinct parts)
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(bp.width * 0.43, bp.width * 0.46, bp.height - 0.28, 10),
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
    // Composite Mana Obelisk (pedestal + faceted crystal spire + floating rune halo)
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.9, 0.75, 6),
      darkCapMat
    );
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

    crystalRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.06, 8, 20),
      brassTrimMat
    );
    crystalRing.position.y = bp.height * 0.62;
    group.add(crystalRing);
  } else {
    // Wall, Parapet, or Conjured Terra Bastion (body + beveled top cap + side brass clamps)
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
 * Composite 10-part Rival Wizard 3D Avatar with telegraphed casting orb, ward dome, and grounded contact shadow.
 */
export function buildWizardRig(
  textures: ProceduralTexturePack,
  isSoftwareGl: boolean,
  accentHex = 0xe11d48
): WizardRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // 1. Grounded Contact Shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.9),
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

  // Materials with clear roughness/metalness contrast
  const robeMat = new THREE.MeshStandardMaterial({
    color: 0x241d35,
    roughness: 0.86,
    metalness: 0.08,
  });

  const accentClothMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.68,
    metalness: 0.16,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a857,
    roughness: 0.22,
    metalness: 0.9,
  });

  // 2. Sculpted Robe Silhouette (LatheGeometry, bottom-center grounded at y=0)
  const robePoints = [
    new THREE.Vector2(0.58, 0.04),
    new THREE.Vector2(0.46, 0.55),
    new THREE.Vector2(0.32, 1.05),
    new THREE.Vector2(0.41, 1.48),
    new THREE.Vector2(0.24, 1.62),
  ];
  const robe = new THREE.Mesh(new THREE.LatheGeometry(robePoints, 14), robeMat);
  robe.castShadow = !isSoftwareGl;
  robe.receiveShadow = true;
  bodyGroup.add(robe);

  // 3. Flared Crimson/Accent Mantle & Waist Sash
  const mantle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.56, 0.52, 10, 1, true),
    accentClothMat
  );
  mantle.position.y = 1.38;
  mantle.material.side = THREE.DoubleSide;
  bodyGroup.add(mantle);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 16), brassMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.04;
  bodyGroup.add(belt);

  // 4. Sculpted Brass Pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.28, 0.16, 0.34);
  const leftPauldron = new THREE.Mesh(pauldronGeo, brassMat);
  leftPauldron.position.set(-0.44, 1.54, 0);
  leftPauldron.rotation.z = 0.28;
  bodyGroup.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, brassMat);
  rightPauldron.position.set(0.44, 1.54, 0);
  rightPauldron.rotation.z = -0.28;
  bodyGroup.add(rightPauldron);

  // 5. Arcane Hood + Shadowed Face + Glowing Eyes
  const hoodGroup = new THREE.Group();
  hoodGroup.position.set(0, 1.72, 0);
  const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.33, 0.56, 8), robeMat);
  cowl.position.y = 0.14;
  cowl.rotation.x = -0.18;
  cowl.castShadow = !isSoftwareGl;
  hoodGroup.add(cowl);

  const faceMask = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x09070f, roughness: 0.9 })
  );
  faceMask.position.set(0, 0.04, 0.06);
  hoodGroup.add(faceMask);

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffc86b,
    emissive: 0xff7b29,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.032, 0.04), eyeMat);
  leftEye.position.set(-0.07, 0.07, 0.22);
  hoodGroup.add(leftEye);

  const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.032, 0.04), eyeMat);
  rightEye.position.set(0.07, 0.07, 0.22);
  hoodGroup.add(rightEye);
  bodyGroup.add(hoodGroup);

  // 6. Floating Arcane Brass Halo behind shoulders
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.032, 8, 24), brassMat);
  halo.position.set(0, 1.76, -0.26);
  bodyGroup.add(halo);

  // 7. Hovering Dual Gauntlet Hands
  const buildHand = (side: -1 | 1) => {
    const h = new THREE.Group();
    h.position.set(side * 0.55, 1.25, 0.34);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 8), brassMat);
    cuff.rotation.x = Math.PI / 2;
    h.add(cuff);
    const focus = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: accentHex,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      })
    );
    focus.position.z = 0.16;
    h.add(focus);
    return h;
  };
  const leftHand = buildHand(-1);
  const rightHand = buildHand(1);
  bodyGroup.add(leftHand, rightHand);

  // 8. Telegraphed Windup Spell Charge Orb (grows in front of wizard before firing!)
  const chargeOrbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xff642e,
    emissiveIntensity: 2.8,
    roughness: 0.15,
    transparent: true,
    opacity: 0.92,
  });
  const chargeOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), chargeOrbMat);
  chargeOrb.position.set(0, 1.32, 0.65);
  chargeOrb.visible = false;
  bodyGroup.add(chargeOrb);

  // 9. Hexagonal Arcane Ward Shield (visible when rival is parrying/warding)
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
  const wardMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.75, 6, 1, true), wardMat);
  wardMesh.position.y = 1.1;
  wardMesh.visible = false;
  bodyGroup.add(wardMesh);

  // 10. Floating Diegetic Health Bar above wizard head
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.52, 0);
  const bgMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x120e1a, side: THREE.DoubleSide })
  );
  hpBarGroup.add(bgMesh);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
  );
  hpBarFill.position.z = 0.005;
  hpBarGroup.add(hpBarFill);
  root.add(hpBarGroup);

  return {
    root,
    bodyGroup,
    halo,
    leftHand,
    rightHand,
    chargeOrb,
    chargeOrbMat,
    wardMesh,
    wardMat,
    eyeMat,
    robeMat,
    hpBarFill,
    hpBarGroup,
  };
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

    // Forearm bracer
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.088, 0.36, 8), obsidianMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.z = 0.16;
    g.add(sleeve);

    // Gold cuff ring
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.015, 8, 16), goldMat);
    cuff.position.z = 0.04;
    g.add(cuff);

    // Palm & sculpted knuckle guard
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.14), obsidianMat);
    palm.position.set(0, 0.01, -0.06);
    g.add(palm);

    // Sculpted arcane fingers (3 distinct tapered claws)
    for (let f = -1; f <= 1; f++) {
      const finger = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.11), goldMat);
      finger.position.set(f * 0.036, 0.025 + (f === 0 ? 0.01 : 0), -0.155);
      finger.rotation.x = 0.22;
      g.add(finger);
    }

    // Floating rune gem hovering above palm
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), gemMat);
    gem.position.set(side * -0.05, 0.08, -0.11);
    g.add(gem);

    // Orbiting miniature brass rune ring around wrist
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.008, 6, 20), goldMat);
    ring.position.set(0, 0.02, -0.03);
    g.add(ring);

    return { g, ring };
  };

  const left = buildGauntlet(-1, leftGemMat);
  const right = buildGauntlet(1, rightGemMat);
  root.add(left.g, right.g);

  // Central Spellweaving Charge Core between hands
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

  // Translucent Hexagonal First-Person Ward Barrier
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
