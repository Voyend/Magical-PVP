import {
  ComputedSpell,
  RuneType,
  SpellAugment,
  SpellRecipe,
  SpellShape,
} from './types';

export interface RuneMeta {
  id: RuneType;
  label: string;
  title: string;
  color: string;
  hex: number;
  trait: string;
}

export const RUNE_ORDER: RuneType[] = ['ignis', 'glacies', 'fulgur', 'terra', 'umbra'];

export const RUNE_META: Record<RuneType, RuneMeta> = {
  ignis: {
    id: 'ignis',
    label: 'IGNIS',
    title: 'Ember Rune',
    color: '#ff642e',
    hex: 0xff642e,
    trait: 'Explosive blast & heavy stone demolition',
  },
  glacies: {
    id: 'glacies',
    label: 'GLACIES',
    title: 'Frost Rune',
    color: '#38bdf8',
    hex: 0x38bdf8,
    trait: 'High velocity piercing shards & chill slow',
  },
  fulgur: {
    id: 'fulgur',
    label: 'FULGUR',
    title: 'Storm Rune',
    color: '#c084fc',
    hex: 0xc084fc,
    trait: 'Ultra-fast arc lance & shield shatter',
  },
  terra: {
    id: 'terra',
    label: 'TERRA',
    title: 'Earth Rune',
    color: '#eab308',
    hex: 0xeab308,
    trait: 'Seismic knockback & conjures stone cover',
  },
  umbra: {
    id: 'umbra',
    label: 'UMBRA',
    title: 'Void Rune',
    color: '#ec4899',
    hex: 0xec4899,
    trait: 'Gravity vortex pull & vitality siphon on hit',
  },
};

export const SHAPE_META: Record<SpellShape, { label: string; desc: string }> = {
  orb: {
    label: 'Arcane Orb',
    desc: 'Balanced bolt with crisp travel & splash',
  },
  lance: {
    label: 'Piercing Lance',
    desc: 'Razor-fast snipe bolt, tight radius',
  },
  mortar: {
    label: 'Siege Mortar',
    desc: 'Arched lob over cover with huge demolition radius',
  },
  nova: {
    label: 'Arcane Nova',
    desc: 'Close-range 360° shockwave ring that blasts all nearby foes',
  },
};

export const AUGMENT_META: Record<SpellAugment, { label: string; desc: string }> = {
  overcharge: {
    label: 'Overcharge',
    desc: '+28% wizard damage, slightly higher mana cost',
  },
  swiftcast: {
    label: 'Swiftcast',
    desc: '-26% cooldown & +22% projectile speed',
  },
  siege: {
    label: 'Breachbreaker',
    desc: '+85% structural destruction & +25% blast radius',
  },
};

interface ComboBlueprint {
  name: string;
  tagline: string;
  damage: number;
  structureDamage: number;
  speed: number;
  blastRadius: number;
  manaCost: number;
  cooldown: number;
  knockback: number;
  pullForce?: number;
  lifeSteal?: number;
  slowDuration: number;
  burnDamage: number;
  spawnsBastion?: boolean;
  isBeamLike?: boolean;
}

const COMBO_TABLE: Record<string, ComboBlueprint> = {
  'ignis+ignis': {
    name: 'Cataclysm Meteor',
    tagline: 'Blazing fireball that blasts stone pillars to rubble',
    damage: 28,
    structureDamage: 62,
    speed: 30,
    blastRadius: 3.6,
    manaCost: 24,
    cooldown: 0.95,
    knockback: 9,
    slowDuration: 0,
    burnDamage: 6,
  },
  'glacies+ignis': {
    name: 'Thermal Shockwave',
    tagline: 'Flash-boiling frostfire orb that shatters brittle stone',
    damage: 24,
    structureDamage: 52,
    speed: 35,
    blastRadius: 3.4,
    manaCost: 20,
    cooldown: 0.8,
    knockback: 8,
    slowDuration: 1.5,
    burnDamage: 4,
  },
  'fulgur+ignis': {
    name: 'Solar Plasma Lance',
    tagline: 'Superheated lightning spear with searing impact',
    damage: 26,
    structureDamage: 40,
    speed: 48,
    blastRadius: 2.3,
    manaCost: 22,
    cooldown: 0.85,
    knockback: 6,
    slowDuration: 0,
    burnDamage: 5,
    isBeamLike: true,
  },
  'ignis+terra': {
    name: 'Magma Siege Boulder',
    tagline: 'Molten monolith forged to demolish enemy fortresses',
    damage: 26,
    structureDamage: 84,
    speed: 24,
    blastRadius: 4.2,
    manaCost: 26,
    cooldown: 1.1,
    knockback: 13,
    slowDuration: 0,
    burnDamage: 4,
  },
  'ignis+umbra': {
    name: 'Eclipse Singularity',
    tagline: 'Blazing void core that drags rivals into scorching fire',
    damage: 25,
    structureDamage: 54,
    speed: 31,
    blastRadius: 4.1,
    manaCost: 24,
    cooldown: 0.96,
    knockback: 2,
    pullForce: 11,
    lifeSteal: 5,
    slowDuration: 0,
    burnDamage: 5,
  },
  'glacies+glacies': {
    name: 'Glacial Spear',
    tagline: 'Hyper-velocity crystal spike that chills rival movement',
    damage: 22,
    structureDamage: 30,
    speed: 46,
    blastRadius: 1.8,
    manaCost: 16,
    cooldown: 0.62,
    knockback: 4,
    slowDuration: 2.4,
    burnDamage: 0,
    isBeamLike: true,
  },
  'fulgur+glacies': {
    name: 'Cryo-Arc Bolt',
    tagline: 'Crackling frost-storm pulse with rapid cadence',
    damage: 20,
    structureDamage: 28,
    speed: 52,
    blastRadius: 2.2,
    manaCost: 17,
    cooldown: 0.58,
    knockback: 5,
    slowDuration: 1.8,
    burnDamage: 0,
    isBeamLike: true,
  },
  'glacies+terra': {
    name: 'Permafrost Hammer',
    tagline: 'Heavy crystalline slab that fractures walls & slows',
    damage: 23,
    structureDamage: 58,
    speed: 29,
    blastRadius: 3.0,
    manaCost: 21,
    cooldown: 0.9,
    knockback: 11,
    slowDuration: 2.0,
    burnDamage: 0,
  },
  'glacies+umbra': {
    name: 'Abyssal Frostbite',
    tagline: 'Void-chilled shard that snares foes & siphons vitality',
    damage: 22,
    structureDamage: 34,
    speed: 42,
    blastRadius: 2.7,
    manaCost: 19,
    cooldown: 0.74,
    knockback: 2,
    pullForce: 8,
    lifeSteal: 7,
    slowDuration: 2.2,
    burnDamage: 0,
    isBeamLike: true,
  },
  'fulgur+fulgur': {
    name: 'Tempest Railbolt',
    tagline: 'Near-instant thunderbolt for surgical mid-air snipes',
    damage: 23,
    structureDamage: 32,
    speed: 62,
    blastRadius: 1.9,
    manaCost: 19,
    cooldown: 0.68,
    knockback: 6,
    slowDuration: 0,
    burnDamage: 0,
    isBeamLike: true,
  },
  'fulgur+terra': {
    name: 'Magnetite Pulse',
    tagline: 'Kinetic storm-stone orb with massive knockback',
    damage: 22,
    structureDamage: 66,
    speed: 33,
    blastRadius: 3.5,
    manaCost: 22,
    cooldown: 0.92,
    knockback: 16,
    slowDuration: 0,
    burnDamage: 0,
  },
  'fulgur+umbra': {
    name: 'Voidstorm Lance',
    tagline: 'Lightning rift bolt that yanks targets out of cover',
    damage: 23,
    structureDamage: 38,
    speed: 50,
    blastRadius: 3.0,
    manaCost: 21,
    cooldown: 0.76,
    knockback: 2,
    pullForce: 12,
    lifeSteal: 6,
    slowDuration: 0,
    burnDamage: 0,
    isBeamLike: true,
  },
  'terra+terra': {
    name: 'Raise Bastion',
    tagline: 'Erects a destructible runic stone wall & launches shockwave',
    damage: 16,
    structureDamage: 48,
    speed: 26,
    blastRadius: 2.6,
    manaCost: 26,
    cooldown: 1.8,
    knockback: 12,
    slowDuration: 0,
    burnDamage: 0,
    spawnsBastion: true,
  },
  'terra+umbra': {
    name: 'Gravity Monolith',
    tagline: 'Collapsing void boulder that crushes walls & pulls rivals',
    damage: 24,
    structureDamage: 74,
    speed: 27,
    blastRadius: 4.3,
    manaCost: 25,
    cooldown: 1.05,
    knockback: 3,
    pullForce: 15,
    lifeSteal: 6,
    slowDuration: 1.0,
    burnDamage: 0,
  },
  'umbra+umbra': {
    name: 'Soul Siphon Vortex',
    tagline: 'Pure void singularity that drags wizards inward & heals caster',
    damage: 21,
    structureDamage: 40,
    speed: 36,
    blastRadius: 4.5,
    manaCost: 23,
    cooldown: 0.92,
    knockback: 0,
    pullForce: 17,
    lifeSteal: 11,
    slowDuration: 1.2,
    burnDamage: 0,
  },
};

export function getComboKey(a: RuneType, b: RuneType): string {
  return a <= b ? `${a}+${b}` : `${b}+${a}`;
}

export function computeSpell(recipe: SpellRecipe): ComputedSpell {
  const key = getComboKey(recipe.runeA, recipe.runeB);
  const base = COMBO_TABLE[key] ?? COMBO_TABLE['ignis+ignis'];
  const metaA = RUNE_META[recipe.runeA] ?? RUNE_META.ignis;
  const metaB = RUNE_META[recipe.runeB] ?? RUNE_META.ignis;

  let damage = base.damage;
  let structureDamage = base.structureDamage;
  let speed = base.speed;
  let blastRadius = base.blastRadius;
  let manaCost = base.manaCost;
  let cooldown = base.cooldown;
  let gravity = 0;
  let projectileRadius = 0.28;
  let isBeamLike = Boolean(base.isBeamLike);
  let isNova = false;
  let knockback = base.knockback;

  if (recipe.shape === 'lance') {
    speed *= 1.32;
    blastRadius *= 0.72;
    damage *= 1.06;
    projectileRadius = 0.19;
    isBeamLike = true;
  } else if (recipe.shape === 'mortar') {
    speed *= 0.72;
    gravity = 16.5;
    blastRadius *= 1.38;
    structureDamage *= 1.32;
    projectileRadius = 0.36;
    isBeamLike = false;
  } else if (recipe.shape === 'nova') {
    isNova = true;
    isBeamLike = false;
    speed = 0;
    gravity = 0;
    blastRadius = Math.max(7.2, base.blastRadius * 2.15);
    damage *= 0.94;
    structureDamage *= 1.15;
    knockback = Math.max(12, knockback * 1.25);
    cooldown *= 1.18;
    manaCost = Math.round(manaCost * 1.1);
  } else {
    gravity = 1.6;
  }

  if (recipe.augment === 'overcharge') {
    damage *= 1.28;
    manaCost = Math.round(manaCost * 1.18);
  } else if (recipe.augment === 'swiftcast') {
    cooldown *= 0.74;
    speed *= 1.22;
  } else if (recipe.augment === 'siege') {
    structureDamage *= 1.85;
    blastRadius *= 1.25;
  }

  return {
    recipe,
    name: base.name,
    tagline: base.tagline,
    primaryColor: metaA.color,
    secondaryColor: metaB.color,
    primaryHex: metaA.hex,
    secondaryHex: metaB.hex,
    damage: Math.round(damage),
    structureDamage: Math.round(structureDamage),
    speed,
    blastRadius,
    manaCost: Math.round(manaCost),
    cooldown,
    gravity,
    projectileRadius,
    knockback,
    pullForce: base.pullForce ?? 0,
    lifeSteal: base.lifeSteal ?? 0,
    slowDuration: base.slowDuration,
    burnDamage: base.burnDamage,
    spawnsBastion: Boolean(base.spawnsBastion),
    isBeamLike,
    isNova,
  };
}

export const DEFAULT_GRIMOIRE: [SpellRecipe, SpellRecipe, SpellRecipe] = [
  {
    id: 'slot-1',
    runeA: 'ignis',
    runeB: 'terra',
    shape: 'orb',
    augment: 'siege',
  },
  {
    id: 'slot-2',
    runeA: 'fulgur',
    runeB: 'glacies',
    shape: 'lance',
    augment: 'swiftcast',
  },
  {
    id: 'slot-3',
    runeA: 'umbra',
    runeB: 'ignis',
    shape: 'nova',
    augment: 'overcharge',
  },
];
