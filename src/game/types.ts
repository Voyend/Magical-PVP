export type RuneType = 'ignis' | 'glacies' | 'fulgur' | 'terra' | 'umbra';

export type SpellShape = 'orb' | 'lance' | 'mortar' | 'nova';

export type SpellAugment = 'overcharge' | 'swiftcast' | 'siege';

export type ArenaId = 'sanctum' | 'foundry' | 'glacier';

export type LanMatchMode = 'ffa' | 'teams';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type CameraPerspective = 'first' | 'third';

export type PowerUpKind = 'overdrive' | 'aegis' | 'aether' | 'zephyr';

export type ArenaEventKind =
  | 'low_gravity'
  | 'meteor_storm'
  | 'mana_overcharge'
  | 'sanctum_quake';

export type HapticPattern = 'cast' | 'hit' | 'parry' | 'damage' | 'pickup' | 'quake';

export type LoadingStage =
  | 'init'
  | 'textures'
  | 'environment'
  | 'arena_data'
  | 'destructibles'
  | 'shaders';

export interface LoadingProgress {
  active: boolean;
  isInitial: boolean;
  arenaId: ArenaId;
  progress: number; // 0..100
  stage: LoadingStage;
}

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
  pullForce: number;
  lifeSteal: number;
  slowDuration: number;
  burnDamage: number;
  spawnsBastion: boolean;
  isBeamLike: boolean;
  isNova: boolean;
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

export interface PowerUpState {
  id: string;
  kind: PowerUpKind;
  x: number;
  y: number;
  z: number;
  active: boolean;
}

export interface ActiveArenaEvent {
  kind: ArenaEventKind;
  remaining: number;
  duration: number;
}

export interface ActiveBuffs {
  overdrive: number;
  aether: number;
  zephyr: number;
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

export interface HudRosterEntry {
  id: string;
  name: string;
  slotIndex: number;
  team: 0 | 1;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  kills: number;
  roundsWon: number;
  isSelf: boolean;
  isHost: boolean;
}

export interface PlayerMatchStats {
  id: string;
  name: string;
  slotIndex: number;
  team: 0 | 1;
  isSelf: boolean;
  roundsWon: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  accuracy: number; // 0..100 integer
  blocksDestroyed: number;
  parries: number;
  damageDealt: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  arenaId: ArenaId;
  lanMode: LanMatchMode;
  eventsEnabled: boolean;
  cameraPerspective: CameraPerspective;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  mana: number;
  maxMana: number;
  selfAlive: boolean;
  selfTeam: 0 | 1;
  isHost: boolean;
  rivalName: string;
  rivalHp: number;
  rivalMaxHp: number;
  rivalConnected: boolean;
  playerRounds: number;
  rivalRounds: number;
  teamRounds: [number, number];
  roster: HudRosterEntry[];
  matchStats: PlayerMatchStats[];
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
  skill1Cooldown: number;
  skill1MaxCooldown: number;
  skill2Cooldown: number;
  skill2MaxCooldown: number;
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
  roundWinnerLabel: string | null;
  matchWinnerLabel: string | null;
  activeEvent: ActiveArenaEvent | null;
  buffs: ActiveBuffs;
  roomCode: string | null;
  pingMs: number;
  feed: KillFeedItem[];
}

export interface LanRoomSummary {
  code: string;
  hostName: string;
  arenaId: ArenaId;
  lanMode: LanMatchMode;
  eventsEnabled: boolean;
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
  arenaId?: ArenaId;
  lanMode?: LanMatchMode;
  eventsEnabled?: boolean;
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
  slotIndex: number;
  team: 0 | 1;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  warding: boolean;
  charging: number;
  activeRune: RuneType;
  roundsWon: number;
  kills: number;
  shotsFired?: number;
  shotsHit?: number;
  blocksDestroyed?: number;
  parries?: number;
  damageDealt?: number;
  isHost?: boolean;
}
