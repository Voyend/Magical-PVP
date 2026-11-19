import { DestructibleBlueprint } from './types';

export const ARENA_RADIUS = 25.5;
export const INNER_DAIS_RADIUS = 8.5;
export const OUTER_RING_INNER = 17.5;

/**
 * Deterministic ground elevation for the hexagonal sky-sanctum terrace.
 * Keeps every prop, pillar, wizard, and player grounded with zero floating.
 */
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  // Central raised hexagonal rune dais (+0.32m smooth bevel)
  if (dist < INNER_DAIS_RADIUS - 0.8) {
    return 0.32;
  }
  if (dist < INNER_DAIS_RADIUS + 0.6) {
    const t = (dist - (INNER_DAIS_RADIUS - 0.8)) / 1.4;
    return 0.32 * (1 - t * t * (3 - 2 * t));
  }
  // Outer promenade raised rim (+0.52m smooth bevel)
  if (dist > OUTER_RING_INNER + 0.9) {
    return 0.52;
  }
  if (dist > OUTER_RING_INNER - 0.5) {
    const t = (dist - (OUTER_RING_INNER - 0.5)) / 1.4;
    return 0.52 * (t * t * (3 - 2 * t));
  }
  return 0;
}

export const SPAWN_POINTS: Array<{ x: number; z: number; yaw: number }> = [
  { x: 0, z: 18.5, yaw: 0 }, // South terrace facing North
  { x: 0, z: -18.5, yaw: Math.PI }, // North terrace facing South
];

/**
 * Generates the initial set of destructible architectural blocks in the arena.
 * Pillars stack 3 breakable drums vertically; cover walls stack 2 blocks;
 * 4 mana obelisks stand at diagonal flanks; 2 central low parapets frame the dais.
 */
export function createInitialArenaBlocks(): DestructibleBlueprint[] {
  const blocks: DestructibleBlueprint[] = [];

  // 1. Six ancient fluted columns ringing the mid-arena (3 stacked segments each = 18 blocks)
  const pillarRingRadius = 11.8;
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + Math.PI / 6;
    const px = Math.cos(angle) * pillarRingRadius;
    const pz = Math.sin(angle) * pillarRingRadius;
    const baseY = groundHeightAt(px, pz);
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

  // 2. Six carved stone cover walls positioned for tactical peeking (2 stacked segments each = 12 blocks)
  const wallConfigs: Array<{ x: number; z: number; rotY: number }> = [
    { x: -6.2, z: 12.2, rotY: 0.25 },
    { x: 6.2, z: 12.2, rotY: -0.25 },
    { x: -6.2, z: -12.2, rotY: -0.25 },
    { x: 6.2, z: -12.2, rotY: 0.25 },
    { x: -13.5, z: 0, rotY: Math.PI / 2 },
    { x: 13.5, z: 0, rotY: Math.PI / 2 },
  ];

  wallConfigs.forEach((wc, idx) => {
    const baseY = groundHeightAt(wc.x, wc.z);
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

  // 3. Four glowing Mana Obelisks at the cardinal-diagonal flanks (shattering restores mana!)
  const obeliskCoords: Array<{ x: number; z: number }> = [
    { x: -15.5, z: 9.0 },
    { x: 15.5, z: 9.0 },
    { x: -15.5, z: -9.0 },
    { x: 15.5, z: -9.0 },
  ];
  obeliskCoords.forEach((oc, idx) => {
    const baseY = groundHeightAt(oc.x, oc.z);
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

  // 4. Two central dais low parapets for dramatic close-quarters spell duels
  const parapetCoords: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: 5.4, rotY: 0 },
    { x: 0, z: -5.4, rotY: 0 },
  ];
  parapetCoords.forEach((pc, idx) => {
    const baseY = groundHeightAt(pc.x, pc.z);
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
