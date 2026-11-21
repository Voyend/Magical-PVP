export type RuneType = 'ignis' | 'glacies' | 'fulgur' | 'terra';

export type SpellShape = 'orb' | 'lance' | 'mortar';

export type SpellAugment = 'overcharge' | 'swiftcast' | 'siege';

export interface SpellRecipe {
  id: string;
  runeA: RuneType;
  runeB: RuneType;
  shape: SpellShape;
  augment: SpellAugment;
}

export interface ComputedSpell {
  recipe: SpellRecipe;
  name: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  primaryHex: number;
  secondaryHex: number;
  damage: number;
  structureDamage: number;
  speed: number;
  blastRadius: number;
  manaCost: number;
  cooldown: number;
  gravity: number;
  projectileRadius: number;
  knockback: number;
  slowDuration: number;
  burnDamage: number;
  spawnsBastion: boolean;
  isBeamLike: boolean;
}

export type DestructibleKind = 'pillar' | 'wall' | 'obelisk' | 'parapet' | 'bastion';

export interface DestructibleBlueprint {
  id: string;
  kind: DestructibleKind;
  x: number;
  y: number; // bottom Y
  z: number;
  width: number;
  height: number;
  depth: number;
  rotY: number;
  maxHp: number;
  hp: number;
  destroyed: boolean;
}

export type GameMode = 'solo' | 'lan';

export type GamePhase =
  | 'title'
  | 'playing'
  | 'paused'
  | 'round_over'
  | 'match_over';

export interface KillFeedItem {
  id: number;
  text: string;
  accent: string;
  timestamp: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  rivalName: string;
  rivalHp: number;
  rivalMaxHp: number;
  rivalConnected: boolean;
  playerRounds: number;
  rivalRounds: number;
  roundNumber: number;
  roundsToWin: number;
  roundTimer: number;
  activeSlot: number;
  chargeRatio: number; // 0..1
  wardActive: boolean;
  wardCooldown: number;
  wardMaxCooldown: number;
  blinkCooldown: number;
  blinkMaxCooldown: number;
  slotCooldowns: [number, number, number];
  slotMaxCooldowns: [number, number, number];
  weaveRunes: [RuneType, RuneType];
  pointerLocked: boolean;
  blocksDestroyed: number;
  totalBlocks: number;
  parryCount: number;
  hitMarkerTimer: number;
  parryBannerTimer: number;
  damageFlash: number;
  roundWinner: 'player' | 'rival' | 'draw' | null;
  matchWinner: 'player' | 'rival' | null;
  roomCode: string | null;
  pingMs: number;
  feed: KillFeedItem[];
}

export interface LanRoomSummary {
  code: string;
  hostName: string;
  players: number;
  maxPlayers: number;
  roundNumber: number;
}

export interface UdpDiscoveredHost {
  id: string;
  ip: string;
  port: number;
  hostName: string;
  roomCode: string;
  players: number;
  maxPlayers: number;
  roundNumber: number;
  lastSeenMs?: number;
}

export interface LanInfoResponse {
  port: number;
  addresses: string[];
  rooms: LanRoomSummary[];
  udpHosts?: UdpDiscoveredHost[];
}

export interface RemoteWizardState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  warding: boolean;
  charging: number;
  activeRune: RuneType;
  roundsWon: number;
}
