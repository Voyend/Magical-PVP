import { ArenaId, DestructibleBlueprint } from './types';

export const ARENA_RADIUS = 25.5;
export const INNER_DAIS_RADIUS = 8.5;
export const OUTER_RING_INNER = 17.5;

export interface ArenaThemeMeta {
  id: ArenaId;
  accentHex: string;
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunIntensity: number;
  rimColor: number;
  rimIntensity: number;
  floorTint: number;
  stoneTint: number;
  bastionTint: number;
  obeliskTint: number;
  obeliskEmissive: number;
  brazierEmissive: number;
  abyssColor: number;
  runeRingEmissive: number;
}

export const ARENA_ORDER: ArenaId[] = ['sanctum', 'foundry', 'glacier'];

export const ARENA_THEMES: Record<ArenaId, ArenaThemeMeta> = {
  sanctum: {
    id: 'sanctum',
    accentHex: '#e4b464',
    skyHex: 0x1d182b,
    fogHex: 0x1d182b,
    fogDensity: 0.0115,
    hemiSky: 0x9bb4e8,
    hemiGround: 0x5c3e2e,
    sunColor: 0xffcf94,
    sunIntensity: 2.25,
    rimColor: 0x7c8cff,
    rimIntensity: 0.85,
    floorTint: 0xffffff,
    stoneTint: 0xb5a394,
    bastionTint: 0xd29c54,
    obeliskTint: 0x99e9ff,
    obeliskEmissive: 0x1b6ca8,
    brazierEmissive: 0xff5a1f,
    abyssColor: 0x221b30,
    runeRingEmissive: 0xd98a2b,
  },
  foundry: {
    id: 'foundry',
    accentHex: '#f97316',
    skyHex: 0x1b0e10,
    fogHex: 0x241112,
    fogDensity: 0.0132,
    hemiSky: 0xff9a62,
    hemiGround: 0x5c180c,
    sunColor: 0xff8b47,
    sunIntensity: 2.1,
    rimColor: 0xff4518,
    rimIntensity: 1.15,
    floorTint: 0x7a6560,
    stoneTint: 0x615250,
    bastionTint: 0xc2612b,
    obeliskTint: 0xffc875,
    obeliskEmissive: 0xea580c,
    brazierEmissive: 0xff3d00,
    abyssColor: 0x451107,
    runeRingEmissive: 0xff5514,
  },
  glacier: {
    id: 'glacier',
    accentHex: '#38bdf8',
    skyHex: 0x0d1b2d,
    fogHex: 0x102238,
    fogDensity: 0.0108,
    hemiSky: 0xbae6fd,
    hemiGround: 0x26415e,
    sunColor: 0xd8f3ff,
    sunIntensity: 2.2,
    rimColor: 0x818cf8,
    rimIntensity: 1.05,
    floorTint: 0xbfdcf2,
    stoneTint: 0xaed4ec,
    bastionTint: 0x7dd3fc,
    obeliskTint: 0xc4b5fd,
    obeliskEmissive: 0x6366f1,
    brazierEmissive: 0x38bdf8,
    abyssColor: 0x0a1c30,
    runeRingEmissive: 0x38bdf8,
  },
};

export function sanitizeArenaId(raw: unknown): ArenaId {
  if (raw === 'foundry' || raw === 'glacier' || raw === 'sanctum') {
    return raw;
  }
  return 'sanctum';
}

/**
 * Deterministic ground elevation per arena.
 * Keeps every prop, pillar, relic pad, wizard, and player grounded with zero floating.
 */
export function groundHeightAt(x: number, z: number, arenaId: ArenaId = 'sanctum'): number {
  const dist = Math.hypot(x, z);

  if (arenaId === 'foundry') {
    // Central raised volcanic anvil dais (+0.65m)
    if (dist < 6.4) return 0.65;
    if (dist < 7.8) {
      const t = (dist - 6.4) / 1.4;
      return 0.65 * (1 - t * t * (3 - 2 * t)) + 0.22 * (t * t * (3 - 2 * t));
    }
    // Outer bastion terrace rim (+0.72m)
    if (dist > 17.8) return 0.72;
    if (dist > 16.4) {
      const t = (dist - 16.4) / 1.4;
      return 0.22 + 0.5 * (t * t * (3 - 2 * t));
    }
    // Cross causeway bridges slightly raised above recessed basalt quadrants
    const onBridge = Math.abs(x) < 3.4 || Math.abs(z) < 3.4;
    if (onBridge) return 0.24;
    return 0;
  }

  if (arenaId === 'glacier') {
    // Central frozen mirror platform (+0.18m)
    if (dist < 8.4) return 0.18;
    // Twin elevated flanking ice ridges on West & East sides (+0.78m)
    if (Math.abs(x) > 11.2 && Math.abs(x) < 17.6 && Math.abs(z) < 10.2) {
      const edgeX = Math.min(Math.abs(x) - 11.2, 17.6 - Math.abs(x));
      const edgeZ = 10.2 - Math.abs(z);
      const blend = Math.max(0, Math.min(1, Math.min(edgeX, edgeZ) / 1.4));
      return 0.78 * (blend * blend * (3 - 2 * blend));
    }
    // Outer frost promenade (+0.44m)
    if (dist > 18.2) return 0.44;
    if (dist > 16.8) {
      const t = (dist - 16.8) / 1.4;
      return 0.44 * (t * t * (3 - 2 * t));
    }
    return 0;
  }

  // Default: Sky Sanctum
  if (dist < INNER_DAIS_RADIUS - 0.8) {
    return 0.32;
  }
  if (dist < INNER_DAIS_RADIUS + 0.6) {
    const t = (dist - (INNER_DAIS_RADIUS - 0.8)) / 1.4;
    return 0.32 * (1 - t * t * (3 - 2 * t));
  }
  if (dist > OUTER_RING_INNER + 0.9) {
    return 0.52;
  }
  if (dist > OUTER_RING_INNER - 0.5) {
    const t = (dist - (OUTER_RING_INNER - 0.5)) / 1.4;
    return 0.52 * (t * t * (3 - 2 * t));
  }
  return 0;
}

/**
 * 4 symmetrical spawn points supporting 1v1, 3P/4P FFA, and 2v2 Teams.
 * Slot 0 & 2 = Team 0 (South & West), Slot 1 & 3 = Team 1 (North & East)
 */
export const SPAWN_POINTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: 0, z: 18.8, yaw: 0 }, // South facing North
  { x: 0, z: -18.8, yaw: Math.PI }, // North facing South
  { x: -18.8, z: 0, yaw: -Math.PI / 2 }, // West facing East
  { x: 18.8, z: 0, yaw: Math.PI / 2 }, // East facing West
];

export function getArenaRelicPads(arenaId: ArenaId): Array<{ x: number; z: number }> {
  if (arenaId === 'foundry') {
    return [
      { x: 0, z: 0 },
      { x: -11.5, z: -11.5 },
      { x: 11.5, z: 11.5 },
      { x: -11.5, z: 11.5 },
    ];
  }
  if (arenaId === 'glacier') {
    return [
      { x: 0, z: 0 },
      { x: -14.2, z: 0 },
      { x: 14.2, z: 0 },
      { x: 0, z: 11.5 },
    ];
  }
  return [
    { x: 0, z: 0 },
    { x: -9.4, z: 0 },
    { x: 9.4, z: 0 },
    { x: 0, z: -10.5 },
  ];
}

/**
 * Generates the initial set of destructible architectural blocks for the chosen arena.
 */
export function createInitialArenaBlocks(arenaId: ArenaId = 'sanctum'): DestructibleBlueprint[] {
  const blocks: DestructibleBlueprint[] = [];

  if (arenaId === 'foundry') {
    // 1. Four massive corner forge pillars (3 segments each = 12 blocks)
    const cornerPillars: Array<[number, number]> = [
      [-9.5, 9.5],
      [9.5, 9.5],
      [-9.5, -9.5],
      [9.5, -9.5],
    ];
    cornerPillars.forEach(([px, pz], i) => {
      const baseY = groundHeightAt(px, pz, arenaId);
      const segH = 2.05;
      for (let s = 0; s < 3; s++) {
        blocks.push({
          id: `f-pillar-${i}-${s}`,
          kind: 'pillar',
          x: px,
          y: baseY + s * segH,
          z: pz,
          width: 2.1,
          height: segH,
          depth: 2.1,
          rotY: Math.PI / 4,
          maxHp: 105,
          hp: 105,
          destroyed: false,
        });
      }
    });

    // 2. Eight fortified bridge battlements (2 segments each = 16 blocks)
    const wallConfigs: Array<{ x: number; z: number; rotY: number }> = [
      { x: -4.2, z: 13.0, rotY: 0.15 },
      { x: 4.2, z: 13.0, rotY: -0.15 },
      { x: -4.2, z: -13.0, rotY: -0.15 },
      { x: 4.2, z: -13.0, rotY: 0.15 },
      { x: -13.0, z: 4.2, rotY: Math.PI / 2 - 0.15 },
      { x: -13.0, z: -4.2, rotY: Math.PI / 2 + 0.15 },
      { x: 13.0, z: 4.2, rotY: Math.PI / 2 + 0.15 },
      { x: 13.0, z: -4.2, rotY: Math.PI / 2 - 0.15 },
    ];
    wallConfigs.forEach((wc, idx) => {
      const baseY = groundHeightAt(wc.x, wc.z, arenaId);
      for (let s = 0; s < 2; s++) {
        blocks.push({
          id: `f-wall-${idx}-${s}`,
          kind: 'wall',
          x: wc.x,
          y: baseY + s * 1.45,
          z: wc.z,
          width: 3.1,
          height: 1.45,
          depth: 1.05,
          rotY: wc.rotY,
          maxHp: 85,
          hp: 85,
          destroyed: false,
        });
      }
    });

    // 3. Four volcanic mana obelisks around outer flanks
    const obelisks: Array<[number, number]> = [
      [-15.2, 10.8],
      [15.2, 10.8],
      [-15.2, -10.8],
      [15.2, -10.8],
    ];
    obelisks.forEach(([ox, oz], idx) => {
      const baseY = groundHeightAt(ox, oz, arenaId);
      blocks.push({
        id: `f-obelisk-${idx}`,
        kind: 'obelisk',
        x: ox,
        y: baseY,
        z: oz,
        width: 1.5,
        height: 3.9,
        depth: 1.5,
        rotY: Math.PI / 4,
        maxHp: 70,
        hp: 70,
        destroyed: false,
      });
    });

    // 4. Four low anvil shields guarding the central forge platform
    const parapets: Array<{ x: number; z: number; rotY: number }> = [
      { x: 0, z: 5.2, rotY: 0 },
      { x: 0, z: -5.2, rotY: 0 },
      { x: 5.2, z: 0, rotY: Math.PI / 2 },
      { x: -5.2, z: 0, rotY: Math.PI / 2 },
    ];
    parapets.forEach((pc, idx) => {
      const baseY = groundHeightAt(pc.x, pc.z, arenaId);
      blocks.push({
        id: `f-parapet-${idx}`,
        kind: 'parapet',
        x: pc.x,
        y: baseY,
        z: pc.z,
        width: 3.4,
        height: 1.3,
        depth: 0.95,
        rotY: pc.rotY,
        maxHp: 90,
        hp: 90,
        destroyed: false,
      });
    });

    return blocks;
  }

  if (arenaId === 'glacier') {
    // 1. Eight tall crystalline frost monoliths ringing the mirror court (2 segments each = 16 blocks)
    const ringR = 10.4;
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4 + Math.PI / 8;
      const px = Math.cos(angle) * ringR;
      const pz = Math.sin(angle) * ringR;
      const baseY = groundHeightAt(px, pz, arenaId);
      const segH = 2.15;
      for (let s = 0; s < 2; s++) {
        blocks.push({
          id: `g-pillar-${i}-${s}`,
          kind: 'pillar',
          x: px,
          y: baseY + s * segH,
          z: pz,
          width: 1.65,
          height: segH,
          depth: 1.65,
          rotY: angle,
          maxHp: 72,
          hp: 72,
          destroyed: false,
        });
      }
    }

    // 2. Four elevated snow-ridge ice barricades (2 segments each = 8 blocks)
    const wallConfigs: Array<{ x: number; z: number; rotY: number }> = [
      { x: -13.8, z: 5.8, rotY: Math.PI / 2 - 0.2 },
      { x: -13.8, z: -5.8, rotY: Math.PI / 2 + 0.2 },
      { x: 13.8, z: 5.8, rotY: Math.PI / 2 + 0.2 },
      { x: 13.8, z: -5.8, rotY: Math.PI / 2 - 0.2 },
    ];
    wallConfigs.forEach((wc, idx) => {
      const baseY = groundHeightAt(wc.x, wc.z, arenaId);
      for (let s = 0; s < 2; s++) {
        blocks.push({
          id: `g-wall-${idx}-${s}`,
          kind: 'wall',
          x: wc.x,
          y: baseY + s * 1.4,
          z: wc.z,
          width: 3.6,
          height: 1.4,
          depth: 0.9,
          rotY: wc.rotY,
          maxHp: 68,
          hp: 68,
          destroyed: false,
        });
      }
    });

    // 3. Four crystal mana obelisks at cardinal diagonals
    const obelisks: Array<[number, number]> = [
      [-11.8, 13.2],
      [11.8, 13.2],
      [-11.8, -13.2],
      [11.8, -13.2],
    ];
    obelisks.forEach(([ox, oz], idx) => {
      const baseY = groundHeightAt(ox, oz, arenaId);
      blocks.push({
        id: `g-obelisk-${idx}`,
        kind: 'obelisk',
        x: ox,
        y: baseY,
        z: oz,
        width: 1.45,
        height: 4.1,
        depth: 1.45,
        rotY: Math.PI / 4,
        maxHp: 60,
        hp: 60,
        destroyed: false,
      });
    });

    // 4. Four central angled frost prism parapets
    const parapets: Array<{ x: number; z: number; rotY: number }> = [
      { x: -4.4, z: 4.4, rotY: -Math.PI / 4 },
      { x: 4.4, z: 4.4, rotY: Math.PI / 4 },
      { x: -4.4, z: -4.4, rotY: Math.PI / 4 },
      { x: 4.4, z: -4.4, rotY: -Math.PI / 4 },
    ];
    parapets.forEach((pc, idx) => {
      const baseY = groundHeightAt(pc.x, pc.z, arenaId);
      blocks.push({
        id: `g-parapet-${idx}`,
        kind: 'parapet',
        x: pc.x,
        y: baseY,
        z: pc.z,
        width: 3.2,
        height: 1.3,
        depth: 0.85,
        rotY: pc.rotY,
        maxHp: 70,
        hp: 70,
        destroyed: false,
      });
    });

    return blocks;
  }

  // Default: Sky Sanctum (36 blocks)
  const pillarRingRadius = 11.8;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + Math.PI / 6;
    const px = Math.cos(angle) * pillarRingRadius;
    const pz = Math.sin(angle) * pillarRingRadius;
    const baseY = groundHeightAt(px, pz, arenaId);
    const segH = 1.9;
    for (let s = 0; s < 3; s++) {
      blocks.push({
        id: `pillar-${i}-${s}`,
        kind: 'pillar',
        x: px,
        y: baseY + s * segH,
        z: pz,
        width: 1.85,
        height: segH,
        depth: 1.85,
        rotY: angle,
        maxHp: 90,
        hp: 90,
        destroyed: false,
      });
    }
  }

  const wallConfigs: Array<{ x: number; z: number; rotY: number }> = [
    { x: -6.2, z: 12.2, rotY: 0.25 },
    { x: 6.2, z: 12.2, rotY: -0.25 },
    { x: -6.2, z: -12.2, rotY: -0.25 },
    { x: 6.2, z: -12.2, rotY: 0.25 },
    { x: -13.5, z: 0, rotY: Math.PI / 2 },
    { x: 13.5, z: 0, rotY: Math.PI / 2 },
  ];
  wallConfigs.forEach((wc, idx) => {
    const baseY = groundHeightAt(wc.x, wc.z, arenaId);
    for (let s = 0; s < 2; s++) {
      blocks.push({
        id: `wall-${idx}-${s}`,
        kind: 'wall',
        x: wc.x,
        y: baseY + s * 1.45,
        z: wc.z,
        width: 3.4,
        height: 1.45,
        depth: 1.0,
        rotY: wc.rotY,
        maxHp: 75,
        hp: 75,
        destroyed: false,
      });
    }
  });

  const obeliskCoords: Array<{ x: number; z: number }> = [
    { x: -15.5, z: 9.0 },
    { x: 15.5, z: 9.0 },
    { x: -15.5, z: -9.0 },
    { x: 15.5, z: -9.0 },
  ];
  obeliskCoords.forEach((oc, idx) => {
    const baseY = groundHeightAt(oc.x, oc.z, arenaId);
    blocks.push({
      id: `obelisk-${idx}`,
      kind: 'obelisk',
      x: oc.x,
      y: baseY,
      z: oc.z,
      width: 1.45,
      height: 3.8,
      depth: 1.45,
      rotY: Math.PI / 4,
      maxHp: 65,
      hp: 65,
      destroyed: false,
    });
  });

  const parapetCoords: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: 5.4, rotY: 0 },
    { x: 0, z: -5.4, rotY: 0 },
  ];
  parapetCoords.forEach((pc, idx) => {
    const baseY = groundHeightAt(pc.x, pc.z, arenaId);
    blocks.push({
      id: `parapet-${idx}`,
      kind: 'parapet',
      x: pc.x,
      y: baseY,
      z: pc.z,
      width: 4.4,
      height: 1.35,
      depth: 0.95,
      rotY: pc.rotY,
      maxHp: 85,
      hp: 85,
      destroyed: false,
    });
  });

  return blocks;
}
