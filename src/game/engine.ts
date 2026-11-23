import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENA_RADIUS,
  ARENA_THEMES,
  createInitialArenaBlocks,
  getArenaRelicPads,
  groundHeightAt,
  sanitizeArenaId,
  SPAWN_POINTS,
} from './arenaLayout';
import { sanctumAudio } from './audio';
import { triggerHaptic } from './lanDiscovery';
import {
  animateWizardRig,
  buildDestructibleBlockMesh,
  buildFirstPersonHands,
  buildPowerUpRelicMesh,
  buildSanctumEnvironment,
  buildWizardRig,
  createDestructibleSharedMaterials,
  DestructibleSharedMaterials,
  DestructibleVisual,
  disposeObject3D,
  FirstPersonHandsRig,
  POWERUP_COLORS,
  PowerUpVisual,
  updateWizardNameplate,
  WizardAnimInput,
  WizardRig,
} from './models';
import { AsyncResourceLoader } from './resourceLoader';
import { buildWsUrl } from './serverConfig';
import { computeSpell, DEFAULT_GRIMOIRE, RUNE_META, RUNE_ORDER } from './spells';
import { ProceduralTexturePack } from './textures';
import {
  ActiveArenaEvent,
  ActiveBuffs,
  ArenaEventKind,
  ArenaId,
  CameraPerspective,
  ComputedSpell,
  DestructibleBlueprint,
  GameMode,
  GamePhase,
  GraphicsQuality,
  HudRosterEntry,
  HudSnapshot,
  KillFeedItem,
  LanMatchMode,
  LoadingProgress,
  LoadingStage,
  PlayerMatchStats,
  PowerUpKind,
  PowerUpState,
  RuneType,
  SpellRecipe,
} from './types';

// Reusable scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camPivot = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _aimTarget = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scale = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _animInput: WizardAnimInput = {
  vx: 0,
  vy: 0,
  vz: 0,
  yaw: 0,
  pitch: 0,
  onGround: true,
  charging: 0,
  warding: false,
  castRecoil: 0,
  hitFlash: 0,
  alive: true,
  activeRuneHex: 0xff642e,
  seed: 0,
};

const FFA_SLOT_ACCENTS = [0xe11d48, 0x38bdf8, 0xa855f7, 0x10b981];
const TEAM_ACCENTS: [number, number] = [0xf59e0b, 0x38bdf8];
const POWERUP_KINDS: PowerUpKind[] = ['overdrive', 'aegis', 'aether', 'zephyr'];
const EVENT_KINDS: ArenaEventKind[] = [
  'low_gravity',
  'meteor_storm',
  'mana_overcharge',
  'sanctum_quake',
];

type AiTacticalState = 'duel' | 'seek_relic' | 'take_cover' | 'flank_push' | 'dodge_meteor';

interface RemoteWizardActor {
  id: string;
  name: string;
  slotIndex: number;
  team: 0 | 1;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  pitch: number;
  onGround: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  warding: boolean;
  charging: number;
  castRecoil: number;
  activeRune: RuneType;
  roundsWon: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  blocksDestroyed: number;
  parries: number;
  damageDealt: number;
  isHost: boolean;
  slowTimer: number;
  hitFlash: number;
  rig: WizardRig;
}

interface ActiveProjectile {
  id: string;
  owner: 'player' | 'remote';
  ownerId: string;
  ownerTeam: 0 | 1;
  spell: ComputedSpell;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  charge: number;
  age: number;
  maxAge: number;
  mesh: THREE.Group;
  reflected: boolean;
  didHitWizard: boolean;
}

interface ActiveNova {
  group: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  discMat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  maxRadius: number;
}

interface ActiveMeteor {
  group: THREE.Group;
  meteorMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  targetPos: THREE.Vector3;
  startY: number;
  radius: number;
  age: number;
  delaySec: number;
  localAuthoritative: boolean;
}

interface DebrisChunk {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface GlowParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface DynamicFlash {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  peakIntensity: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLoadingProgress?: (progress: LoadingProgress) => void;
  onGrimoireChange?: (recipes: [SpellRecipe, SpellRecipe, SpellRecipe]) => void;
  onLanStatus?: (status: {
    connected: boolean;
    roomCode: string | null;
    error?: string;
    playersCount?: number;
  }) => void;
}

export class SanctumEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack | null = null;
  private resourceLoader = new AsyncResourceLoader();
  private sharedBlockMats: DestructibleSharedMaterials | null = null;
  private isBooted = false;
  private isLoadingArena = true;
  private arenaLoadToken = 0;
  private pendingInitialArenaId: ArenaId = 'sanctum';
  private lastTouchActivity = 0;

  // Lighting refs (updated dynamically on arena switch & events)
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private baseSkyColor = new THREE.Color(0x1d182b);
  private baseFogColor = new THREE.Color(0x1d182b);

  // Environment & Actors
  private arenaId: ArenaId = 'sanctum';
  private arenaGroup: THREE.Group | null = null;
  private braziers: THREE.Mesh[] = [];
  private floaters: THREE.Object3D[] = [];
  private fpHands: FirstPersonHandsRig | null = null;
  private localWizardRig: WizardRig | null = null;
  private remoteWizards = new Map<string, RemoteWizardActor>();
  private destructibles = new Map<string, DestructibleVisual>();
  private powerups = new Map<string, PowerUpVisual>();
  private projectiles: ActiveProjectile[] = [];
  private activeNovas: ActiveNova[] = [];
  private activeMeteors: ActiveMeteor[] = [];

  // Pooled Debris & Particles (InstancedMesh)
  private debrisCount = 120;
  private debrisMesh!: THREE.InstancedMesh;
  private debrisPool: DebrisChunk[] = [];
  private particleCount = 280;
  private particleMesh!: THREE.InstancedMesh;
  private particlePool: GlowParticle[] = [];
  private flashes: DynamicFlash[] = [];
  private particleScale = 1.0;

  // Game Loop State
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private recoilKick = 0;

  // Game Mode & Match State
  private phase: GamePhase = 'title';
  private mode: GameMode = 'solo';
  private lanMode: LanMatchMode = 'ffa';
  private eventsEnabled = true;
  private roundsToWin = 3;
  private roundNumber = 1;
  private playerRounds = 0;
  private rivalRounds = 0;
  private teamRounds: [number, number] = [0, 0];
  private roundTimer = 120;
  private roundResetCountdown = 0;
  private roundWinner: 'player' | 'rival' | 'draw' | null = null;
  private matchWinner: 'player' | 'rival' | null = null;
  private roundWinnerLabel: string | null = null;
  private matchWinnerLabel: string | null = null;
  private blocksDestroyed = 0;
  private totalInitialBlocks = 0;
  private parryCount = 0;
  private feedCounter = 1;
  private feed: KillFeedItem[] = [];

  // Arena Events & Power-Up Director (Solo local + LAN mirrored)
  private activeEvent: ActiveArenaEvent | null = null;
  private soloPowerupTimer = 10;
  private soloEventTimer = 22;
  private soloMeteorSpawnAccum = 0;
  private quakeShakeAccum = 0;
  private soloRelicSeq = 1;
  private buffs: ActiveBuffs = { overdrive: 0, aether: 0, zephyr: 0 };

  // Grimoire & Spells
  private grimoire: [SpellRecipe, SpellRecipe, SpellRecipe] = [
    { ...DEFAULT_GRIMOIRE[0] },
    { ...DEFAULT_GRIMOIRE[1] },
    { ...DEFAULT_GRIMOIRE[2] },
  ];
  private computedSpells: [ComputedSpell, ComputedSpell, ComputedSpell] = [
    computeSpell(DEFAULT_GRIMOIRE[0]),
    computeSpell(DEFAULT_GRIMOIRE[1]),
    computeSpell(DEFAULT_GRIMOIRE[2]),
  ];
  private activeSlot = 0;
  private slotCooldowns: [number, number, number] = [0, 0, 0];

  // Player Physics & Combat State
  private selfName = 'You';
  private selfAlive = true;
  private selfTeam: 0 | 1 = 0;
  private selfKills = 0;
  private selfShotsFired = 0;
  private selfShotsHit = 0;
  private selfBlocksDestroyed = 0;
  private selfDamageDealt = 0;
  private isHost = false;
  private playerPos = new THREE.Vector3(0, 0.52, 18.8);
  private playerVel = new THREE.Vector3();
  private playerYaw = 0;
  private playerPitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private lookSensitivity = 1.05;
  private lookDeadzone = 2;
  private lookSmoothing = 0.35;
  private invertY = false;
  private cameraPerspective: CameraPerspective = 'first';
  private camThirdBlend = 0;
  private hapticsEnabled = true;
  private gyroEnabled = false;
  private gyroSensitivity = 1.0;
  private graphicsQuality: GraphicsQuality = 'high';
  private playerHeight = 1.72;
  private playerRadius = 0.55;
  private onGround = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private playerHp = 100;
  private playerMaxHp = 100;
  private playerShield = 0;
  private readonly playerMaxShield = 50;
  private playerMana = 100;
  private playerMaxMana = 100;
  private playerSlowTimer = 0;
  private playerBurnTimer = 0;
  private playerBurnTick = 0;
  private playerHitFlash = 0;

  // Player Skills (Charge, Ward/Parry, Blink + 2 Dedicated Secondary Skills)
  private isCharging = false;
  private chargeTime = 0;
  private wardTimer = 0;
  private wardElapsed = 0;
  private wardCooldown = 0;
  private readonly wardDuration = 0.48;
  private readonly wardPerfectWindow = 0.27;
  private readonly wardMaxCooldown = 2.0;
  private blinkCooldown = 0;
  private readonly blinkMaxCooldown = 2.5;
  private blinkIframes = 0;
  private skill1Cooldown = 0;
  private readonly skill1MaxCooldown = 7.5;
  private skill2Cooldown = 0;
  private readonly skill2MaxCooldown = 11.0;
  private pendingVolleyShots = 0;
  private volleyShotTimer = 0;
  private volleyRune: RuneType = 'fulgur';
  private fovKick = 0;

  // Feedback Timers
  private hitMarkerTimer = 0;
  private parryBannerTimer = 0;
  private damageFlash = 0;

  // Solo AI Tactical Brain (drives remoteWizards.get('ai_valen'))
  private readonly soloAiId = 'ai_valen';
  private aiState: AiTacticalState = 'duel';
  private aiStateTimer = 1.6;
  private aiStrafeDir = 1;
  private aiStrafeTimer = 1.6;
  private aiCastCooldown = 1.8;
  private aiWindupTimer = 0;
  private aiWindupDuration = 0.58;
  private aiPendingSpell: ComputedSpell | null = null;
  private aiWardTimer = 0;
  private aiWardCooldown = 5.5;
  private aiBlinkCooldown = 6.5;
  private aiJumpCooldown = 2.8;
  private aiSkillCooldown = 9.0;
  private aiCoverGoal = new THREE.Vector3();
  private aiHasCoverGoal = false;
  private aiEvaluatedProjectiles = new Set<string>();
  private aiOverdriveTimer = 0;
  private aiZephyrTimer = 0;
  private lanMatchStatsOverride: PlayerMatchStats[] | null = null;

  // Input State (Desktop + Android Touch)
  private keys = new Set<string>();
  private pointerLocked = false;
  private mouseDragLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;

  // LAN WebSocket Client State
  private ws: WebSocket | null = null;
  private selfLanId: string | null = null;
  private selfSlotIndex = 0;
  private roomCode: string | null = null;
  private lanSyncAccum = 0;
  private pingMs = 0;
  private pingTimer = 0;
  private lastGyroTime = 0;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialArenaId: ArenaId = 'sanctum'
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.arenaId = sanitizeArenaId(initialArenaId);
    this.pendingInitialArenaId = this.arenaId;
    this.isSoftwareGl = this.detectSoftwareGl();

    this.initRendererAndScene();
    this.initLighting();
    this.initPools();
    this.bindEvents();

    this.lastTime = performance.now();
    this.emitHud();
    this.tick();
    void this.bootAsync();
  }

  private nextFrame(): Promise<void> {
    return new Promise((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }

  private emitLoading(
    active: boolean,
    isInitial: boolean,
    arenaId: ArenaId,
    progress: number,
    stage: LoadingStage
  ): void {
    if (this.disposed) return;
    this.callbacks.onLoadingProgress?.({
      active,
      isInitial,
      arenaId,
      progress: Math.max(0, Math.min(100, progress)),
      stage,
    });
  }

  private async bootAsync(): Promise<void> {
    const targetArena = this.pendingInitialArenaId;
    const token = ++this.arenaLoadToken;
    this.isLoadingArena = true;
    this.emitLoading(true, true, targetArena, 6, 'init');
    await this.nextFrame();
    if (this.disposed) return;

    // 1. Off-thread Web Worker procedural texture generation (zero main-thread freeze)
    this.emitLoading(true, true, targetArena, 12, 'textures');
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = await this.resourceLoader.loadProceduralTextures(maxAniso, (ratio) => {
      this.emitLoading(true, true, targetArena, 12 + ratio * 46, 'textures');
    });
    if (this.disposed) return;

    await this.nextFrame();
    if (this.disposed) return;

    // 2. Environment lighting cubemap & First-person arcane gauntlets
    this.emitLoading(true, true, targetArena, 62, 'environment');
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.fpHands = buildFirstPersonHands();
    this.camera.add(this.fpHands.root);
    this.fpHands.root.visible = false;
    this.localWizardRig = buildWizardRig(
      this.textures,
      this.isSoftwareGl,
      0xf59e0b,
      this.selfName,
      true
    );
    this.localWizardRig.root.visible = false;
    this.scene.add(this.localWizardRig.root);
    this.syncHandGems();

    await this.nextFrame();
    if (this.disposed) return;

    // 3. Off-thread Web Worker arena layout & horizon crag computation
    const resolvedArena = this.pendingInitialArenaId;
    this.emitLoading(true, true, resolvedArena, 68, 'arena_data');
    const prepared = await this.resourceLoader.prepareArena(resolvedArena, (ratio) => {
      this.emitLoading(true, true, resolvedArena, 68 + ratio * 10, 'arena_data');
    });
    if (this.disposed) return;

    await this.nextFrame();
    if (this.disposed) return;

    // 4. Assemble arena architecture
    this.emitLoading(true, true, resolvedArena, 80, 'environment');
    this.arenaId = resolvedArena;
    this.applyArenaTheme(resolvedArena);
    this.sharedBlockMats?.dispose();
    this.sharedBlockMats = createDestructibleSharedMaterials(resolvedArena);
    const env = buildSanctumEnvironment(this.textures, this.isSoftwareGl, resolvedArena, {
      count: prepared.cragCount,
      matrices: prepared.cragMatrices,
      colors: prepared.cragColors,
    });
    this.arenaGroup = env.group;
    this.braziers = env.braziers;
    this.floaters = env.floaters;
    this.scene.add(this.arenaGroup);

    await this.nextFrame();
    if (this.disposed) return;

    // 5. Time-sliced destructible architecture upload (6 blocks per frame)
    this.emitLoading(true, true, resolvedArena, 83, 'destructibles');
    await this.rebuildDestructiblesAsync(prepared.blocks, token, (ratio) => {
      this.emitLoading(true, true, resolvedArena, 83 + ratio * 12, 'destructibles');
    });
    if (this.disposed) return;

    // 6. Rival showcase wizard & async shader pre-compilation
    this.emitLoading(true, true, resolvedArena, 96, 'shaders');
    const ai = this.ensureSoloAiWizard();
    if (this.phase === 'title') {
      ai.pos.set(0, groundHeightAt(0, -10, resolvedArena), -10);
      ai.targetPos.copy(ai.pos);
      ai.rig.root.position.copy(ai.pos);
    }

    await this.nextFrame();
    if (this.disposed) return;

    if (!this.isSoftwareGl) {
      try {
        if (typeof this.renderer.compileAsync === 'function') {
          await this.renderer.compileAsync(this.scene, this.camera);
        } else {
          this.renderer.compile(this.scene, this.camera);
        }
      } catch {
        // ignore shader prewarm fallback
      }
    }
    if (this.disposed) return;

    this.isBooted = true;
    this.isLoadingArena = false;
    this.lastTime = performance.now();
    this.emitLoading(true, true, resolvedArena, 100, 'shaders');
    await this.nextFrame();
    if (this.disposed) return;
    this.emitLoading(false, true, resolvedArena, 100, 'shaders');
    this.emitHud();

    // If user selected another arena while initial boot was running, transition to it now
    if (this.pendingInitialArenaId !== resolvedArena) {
      void this.loadArenaAsync(this.pendingInitialArenaId, {
        showOverlay: true,
        onComplete: () => {
          if (this.phase === 'title') {
            const w = this.remoteWizards.get(this.soloAiId);
            if (w) {
              w.pos.set(0, groundHeightAt(0, -10, this.arenaId), -10);
              w.targetPos.copy(w.pos);
              w.rig.root.position.copy(w.pos);
            }
          }
        },
      });
    }
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  private initRendererAndScene(): void {
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const theme = ARENA_THEMES[this.arenaId];
    this.baseSkyColor.setHex(theme.skyHex);
    this.baseFogColor.setHex(theme.fogHex);
    this.scene.background = this.baseSkyColor.clone();
    this.scene.fog = new THREE.FogExp2(theme.fogHex, theme.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      76,
      (this.container.clientWidth || window.innerWidth) /
        Math.max(1, this.container.clientHeight || window.innerHeight),
      0.1,
      320
    );
    this.scene.add(this.camera);
    this.applyGraphicsQuality();
  }

  private initLighting(): void {
    const theme = ARENA_THEMES[this.arenaId];
    this.hemiLight = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 0.92);
    this.hemiLight.position.set(0, 45, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = !this.isSoftwareGl && this.graphicsQuality !== 'low';
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 110;
    const d = 30;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(theme.rimColor, theme.rimIntensity);
    this.rimLight.position.set(-28, 18, -26);
    this.scene.add(this.rimLight);

    for (let i = 0; i < 3; i++) {
      const light = new THREE.PointLight(0xff7733, 0, 14, 2);
      light.position.set(0, -50, 0);
      this.scene.add(light);
      this.flashes.push({ light, life: 0, maxLife: 0.3, peakIntensity: 0 });
    }
  }

  private initPools(): void {
    const debrisGeo = new THREE.DodecahedronGeometry(0.28, 0);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.08,
    });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, this.debrisCount);
    this.debrisMesh.frustumCulled = false;
    for (let i = 0; i < this.debrisCount; i++) {
      this.debrisPool.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 0,
        life: 0,
        maxLife: 1,
        color: new THREE.Color(0x9a897a),
      });
      _mat4.makeScale(0, 0, 0);
      this.debrisMesh.setMatrixAt(i, _mat4);
      this.debrisMesh.setColorAt(i, this.debrisPool[i].color);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.debrisMesh);

    const partGeo = new THREE.OctahedronGeometry(0.16, 0);
    const partMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, this.particleCount);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.particleCount; i++) {
      this.particlePool.push({
        active: false,
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        scale: 0,
        life: 0,
        maxLife: 0.5,
        color: new THREE.Color(0xffaa33),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, this.particlePool[i].color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  private applyArenaTheme(arenaId: ArenaId): void {
    const theme = ARENA_THEMES[arenaId];
    this.baseSkyColor.setHex(theme.skyHex);
    this.baseFogColor.setHex(theme.fogHex);
    this.scene.background = this.baseSkyColor.clone();
    this.scene.fog = new THREE.FogExp2(theme.fogHex, theme.fogDensity);
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.sunLight.color.setHex(theme.sunColor);
    this.sunLight.intensity = theme.sunIntensity;
    this.rimLight.color.setHex(theme.rimColor);
    this.rimLight.intensity = theme.rimIntensity;
  }

  private applyGraphicsQuality(): void {
    const isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    const nativeDpr = window.devicePixelRatio || 1;

    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.particleScale = 0.5;
      return;
    }

    if (this.graphicsQuality === 'low') {
      this.renderer.setPixelRatio(0.85);
      this.renderer.shadowMap.enabled = false;
      if (this.sunLight) this.sunLight.castShadow = false;
      this.particleScale = 0.45;
    } else if (this.graphicsQuality === 'medium') {
      this.renderer.setPixelRatio(Math.min(nativeDpr, 1.2));
      this.renderer.shadowMap.enabled = true;
      if (this.sunLight) this.sunLight.castShadow = true;
      this.particleScale = 0.75;
    } else {
      this.renderer.setPixelRatio(Math.min(nativeDpr, isTouchDevice ? 1.65 : 2.0));
      this.renderer.shadowMap.enabled = true;
      if (this.sunLight) this.sunLight.castShadow = true;
      this.particleScale = 1.0;
    }
  }

  private clearDestructibles(): void {
    for (const vis of this.destructibles.values()) {
      this.scene.remove(vis.group);
      disposeObject3D(vis.group);
    }
    this.destructibles.clear();
  }

  /**
   * Time-sliced destructible block creation (6 blocks per animation frame)
   * so switching or resetting arenas never stalls the main UI thread.
   */
  private async rebuildDestructiblesAsync(
    blueprints: DestructibleBlueprint[],
    token: number,
    onProgress?: (ratio: number) => void
  ): Promise<boolean> {
    if (!this.textures) return false;
    this.clearDestructibles();
    this.blocksDestroyed = 0;
    this.totalInitialBlocks = blueprints.length;

    const total = Math.max(1, blueprints.length);
    const batchSize = 6;
    for (let i = 0; i < blueprints.length; i++) {
      if (this.disposed || token !== this.arenaLoadToken) return false;
      const bp = blueprints[i];
      if (bp.destroyed) {
        this.blocksDestroyed += 1;
      } else {
        const vis = buildDestructibleBlockMesh(
          bp,
          this.textures,
          this.isSoftwareGl,
          this.arenaId,
          this.sharedBlockMats ?? undefined
        );
        this.updateBlockDamageVisual(vis);
        this.destructibles.set(bp.id, vis);
        this.scene.add(vis.group);
      }

      if ((i + 1) % batchSize === 0 || i === blueprints.length - 1) {
        onProgress?.((i + 1) / total);
        await this.nextFrame();
      }
    }
    return !this.disposed && token === this.arenaLoadToken;
  }

  private async loadArenaAsync(
    arenaId: ArenaId,
    opts?: {
      blocksOverride?: DestructibleBlueprint[];
      showOverlay?: boolean;
      forceRebuildEnv?: boolean;
      onComplete?: () => void;
    }
  ): Promise<void> {
    const sanitized = sanitizeArenaId(arenaId);
    const showOverlay = opts?.showOverlay ?? true;

    if (!this.isBooted || !this.textures) {
      this.pendingInitialArenaId = sanitized;
      return;
    }

    const token = ++this.arenaLoadToken;
    const needsEnvRebuild =
      Boolean(opts?.forceRebuildEnv) || this.arenaId !== sanitized || !this.arenaGroup;

    this.isLoadingArena = true;
    this.resetMovementAndInputState();

    if (showOverlay) {
      this.emitLoading(true, false, sanitized, 8, 'arena_data');
      await this.nextFrame();
      if (this.disposed || token !== this.arenaLoadToken) return;
    }

    // 1. Off-thread Web Worker prepares arena blueprint & crag transforms
    const prepared = await this.resourceLoader.prepareArena(sanitized, (ratio) => {
      if (showOverlay) {
        this.emitLoading(true, false, sanitized, 10 + ratio * 28, 'arena_data');
      }
    });
    if (this.disposed || token !== this.arenaLoadToken) return;

    // 2. Rebuild arena environment if switching maps
    if (needsEnvRebuild) {
      if (showOverlay) {
        this.emitLoading(true, false, sanitized, 42, 'environment');
        await this.nextFrame();
        if (this.disposed || token !== this.arenaLoadToken) return;
      }

      this.clearDestructibles();
      if (this.arenaGroup) {
        this.scene.remove(this.arenaGroup);
        disposeObject3D(this.arenaGroup);
        this.arenaGroup = null;
      }
      this.sharedBlockMats?.dispose();
      this.sharedBlockMats = createDestructibleSharedMaterials(sanitized);

      this.arenaId = sanitized;
      this.applyArenaTheme(sanitized);

      const env = buildSanctumEnvironment(this.textures, this.isSoftwareGl, sanitized, {
        count: prepared.cragCount,
        matrices: prepared.cragMatrices,
        colors: prepared.cragColors,
      });
      this.arenaGroup = env.group;
      this.braziers = env.braziers;
      this.floaters = env.floaters;
      this.scene.add(this.arenaGroup);

      if (showOverlay) {
        this.emitLoading(true, false, sanitized, 56, 'destructibles');
        await this.nextFrame();
        if (this.disposed || token !== this.arenaLoadToken) return;
      }
    } else if (showOverlay) {
      this.emitLoading(true, false, sanitized, 52, 'destructibles');
      await this.nextFrame();
      if (this.disposed || token !== this.arenaLoadToken) return;
    }

    // 3. Time-sliced destructible block upload (6 blocks per frame)
    const blocks = opts?.blocksOverride ?? prepared.blocks;
    const builtOk = await this.rebuildDestructiblesAsync(blocks, token, (ratio) => {
      if (showOverlay) {
        this.emitLoading(true, false, sanitized, 56 + ratio * 36, 'destructibles');
      }
    });
    if (!builtOk) return;

    // 4. Async shader warm-up on map change
    if (needsEnvRebuild && !this.isSoftwareGl) {
      if (showOverlay) {
        this.emitLoading(true, false, sanitized, 95, 'shaders');
        await this.nextFrame();
        if (this.disposed || token !== this.arenaLoadToken) return;
      }
      try {
        if (typeof this.renderer.compileAsync === 'function') {
          await this.renderer.compileAsync(this.scene, this.camera);
        } else {
          this.renderer.compile(this.scene, this.camera);
        }
      } catch {
        // ignore
      }
    }
    if (this.disposed || token !== this.arenaLoadToken) return;

    opts?.onComplete?.();
    this.isLoadingArena = false;
    this.lastTime = performance.now();
    if (showOverlay) {
      this.emitLoading(true, false, sanitized, 100, 'shaders');
      await this.nextFrame();
      if (this.disposed || token !== this.arenaLoadToken) return;
      this.emitLoading(false, false, sanitized, 100, 'shaders');
    }
    this.emitHud();
  }

  private spawnSingleDestructible(bp: DestructibleBlueprint): void {
    if (!this.textures || this.destructibles.has(bp.id)) return;
    const vis = buildDestructibleBlockMesh(
      bp,
      this.textures,
      this.isSoftwareGl,
      this.arenaId,
      this.sharedBlockMats ?? undefined
    );
    vis.group.position.y = bp.y - bp.height;
    this.destructibles.set(bp.id, vis);
    this.scene.add(vis.group);
    this.spawnBurst(bp.x, bp.y + 0.5, bp.z, 0xeab308, 18, 5.5);
    sanctumAudio.playCast('terra', 0.4);
  }

  private clearPowerups(): void {
    for (const vis of this.powerups.values()) {
      this.scene.remove(vis.group);
      disposeObject3D(vis.group);
    }
    this.powerups.clear();
  }

  private spawnPowerupVisual(p: PowerUpState): void {
    if (!p.active || this.powerups.has(p.id)) return;
    const y = Number.isFinite(p.y) ? p.y : groundHeightAt(p.x, p.z, this.arenaId);
    const vis = buildPowerUpRelicMesh(p.id, p.kind, p.x, y, p.z);
    this.powerups.set(p.id, vis);
    this.scene.add(vis.group);
    this.spawnBurst(p.x, y + 1.1, p.z, POWERUP_COLORS[p.kind].primary, 14, 4.5);
  }

  private removePowerupVisual(id: string): void {
    const vis = this.powerups.get(id);
    if (!vis) return;
    this.scene.remove(vis.group);
    disposeObject3D(vis.group);
    this.powerups.delete(id);
  }

  private clearRemoteWizards(): void {
    for (const w of this.remoteWizards.values()) {
      this.scene.remove(w.rig.root);
      disposeObject3D(w.rig.root);
    }
    this.remoteWizards.clear();
  }

  private getAccentColor(slotIndex: number, team: 0 | 1): number {
    if (this.mode === 'lan' && this.lanMode === 'teams') {
      return TEAM_ACCENTS[team];
    }
    return FFA_SLOT_ACCENTS[slotIndex % FFA_SLOT_ACCENTS.length];
  }

  private upsertRemoteWizard(data: {
    id: string;
    name: string;
    slotIndex: number;
    team: 0 | 1;
    x: number;
    y: number;
    z: number;
    yaw: number;
    hp: number;
    maxHp: number;
    shield?: number;
    alive?: boolean;
    roundsWon?: number;
    kills?: number;
    shotsFired?: number;
    shotsHit?: number;
    blocksDestroyed?: number;
    parries?: number;
    damageDealt?: number;
    isHost?: boolean;
  }): RemoteWizardActor {
    const accent = this.getAccentColor(data.slotIndex, data.team);
    const existing = this.remoteWizards.get(data.id);
    if (existing) {
      const needsLabelRefresh = existing.name !== data.name || existing.team !== data.team;
      existing.name = data.name;
      existing.slotIndex = data.slotIndex;
      existing.team = data.team;
      existing.pos.set(data.x, data.y, data.z);
      existing.prevPos.set(data.x, data.y, data.z);
      existing.targetPos.set(data.x, data.y, data.z);
      existing.yaw = data.yaw;
      existing.targetYaw = data.yaw;
      existing.hp = data.hp;
      existing.maxHp = data.maxHp;
      existing.shield = data.shield ?? 0;
      existing.alive = data.alive ?? data.hp > 0;
      existing.roundsWon = data.roundsWon ?? existing.roundsWon;
      existing.kills = data.kills ?? existing.kills;
      if (typeof data.shotsFired === 'number') existing.shotsFired = data.shotsFired;
      if (typeof data.shotsHit === 'number') existing.shotsHit = data.shotsHit;
      if (typeof data.blocksDestroyed === 'number') existing.blocksDestroyed = data.blocksDestroyed;
      if (typeof data.parries === 'number') existing.parries = data.parries;
      if (typeof data.damageDealt === 'number') existing.damageDealt = data.damageDealt;
      existing.isHost = Boolean(data.isHost);
      existing.rig.root.position.copy(existing.pos);
      existing.rig.root.visible = existing.alive;
      if (existing.alive) existing.rig.deathProgress = 0;
      if (needsLabelRefresh) {
        updateWizardNameplate(existing.rig, existing.name, accent);
      }
      return existing;
    }

    if (!this.textures) {
      throw new Error('Textures not yet loaded');
    }
    const rig = buildWizardRig(this.textures, this.isSoftwareGl, accent, data.name, false);
    rig.root.position.set(data.x, data.y, data.z);
    rig.root.visible = data.alive ?? data.hp > 0;
    this.scene.add(rig.root);

    const actor: RemoteWizardActor = {
      id: data.id,
      name: data.name,
      slotIndex: data.slotIndex,
      team: data.team,
      pos: new THREE.Vector3(data.x, data.y, data.z),
      prevPos: new THREE.Vector3(data.x, data.y, data.z),
      targetPos: new THREE.Vector3(data.x, data.y, data.z),
      vel: new THREE.Vector3(),
      yaw: data.yaw,
      targetYaw: data.yaw,
      pitch: 0,
      onGround: true,
      hp: data.hp,
      maxHp: data.maxHp,
      shield: data.shield ?? 0,
      alive: data.alive ?? data.hp > 0,
      warding: false,
      charging: 0,
      castRecoil: 0,
      activeRune: 'ignis',
      roundsWon: data.roundsWon ?? 0,
      kills: data.kills ?? 0,
      shotsFired: data.shotsFired ?? 0,
      shotsHit: data.shotsHit ?? 0,
      blocksDestroyed: data.blocksDestroyed ?? 0,
      parries: data.parries ?? 0,
      damageDealt: data.damageDealt ?? 0,
      isHost: Boolean(data.isHost),
      slowTimer: 0,
      hitFlash: 0,
      rig,
    };
    this.remoteWizards.set(data.id, actor);
    return actor;
  }

  private ensureSoloAiWizard(): RemoteWizardActor {
    const sp = SPAWN_POINTS[1];
    return this.upsertRemoteWizard({
      id: this.soloAiId,
      name: 'Archmage Valen',
      slotIndex: 0,
      team: 1,
      x: sp.x,
      y: groundHeightAt(sp.x, sp.z, this.arenaId),
      z: sp.z,
      yaw: sp.yaw,
      hp: 100,
      maxHp: 100,
      shield: 0,
      alive: true,
      roundsWon: this.rivalRounds,
      isHost: false,
    });
  }

  // ==================== PUBLIC API FOR REACT UI ====================

  private resetMovementAndInputState(): void {
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.keys.clear();
    this.isCharging = false;
    this.chargeTime = 0;
    this.mouseDragLook = false;
    this.jumpBufferTimer = 0;
  }

  public setArena(arenaId: ArenaId): void {
    const sanitized = sanitizeArenaId(arenaId);
    if (!this.isBooted) {
      this.pendingInitialArenaId = sanitized;
      return;
    }
    if (this.arenaId === sanitized && this.arenaGroup && !this.isLoadingArena) {
      this.emitHud();
      return;
    }
    void this.loadArenaAsync(sanitized, {
      showOverlay: true,
      onComplete: () => {
        if (this.phase === 'title') {
          const ai = this.remoteWizards.get(this.soloAiId);
          if (ai) {
            ai.pos.set(0, groundHeightAt(0, -10, sanitized), -10);
            ai.targetPos.copy(ai.pos);
            ai.rig.root.position.copy(ai.pos);
          }
        }
      },
    });
  }

  public setEventsEnabled(enabled: boolean): void {
    this.eventsEnabled = Boolean(enabled);
    if (!this.eventsEnabled) {
      this.activeEvent = null;
      this.clearPowerups();
      this.clearMeteors();
    }
    this.emitHud();
  }

  public setGrimoire(recipes: [SpellRecipe, SpellRecipe, SpellRecipe]): void {
    this.grimoire = [
      { ...recipes[0] },
      { ...recipes[1] },
      { ...recipes[2] },
    ];
    this.computedSpells = [
      computeSpell(this.grimoire[0]),
      computeSpell(this.grimoire[1]),
      computeSpell(this.grimoire[2]),
    ];
    this.syncHandGems();
    this.emitHud();
  }

  public getGrimoire(): [SpellRecipe, SpellRecipe, SpellRecipe] {
    return this.grimoire;
  }

  public startSoloMatch(arenaId?: ArenaId, eventsEnabled?: boolean): void {
    this.disconnectLan();
    sanctumAudio.unlock();
    this.resetMovementAndInputState();
    const targetArena = sanitizeArenaId(arenaId ?? this.arenaId);
    if (typeof eventsEnabled === 'boolean') this.eventsEnabled = eventsEnabled;

    const finalizeSoloStart = () => {
      this.mode = 'solo';
      this.lanMode = 'ffa';
      this.selfName = 'You';
      this.selfTeam = 0;
      this.selfAlive = true;
      this.selfKills = 0;
      this.selfShotsFired = 0;
      this.selfShotsHit = 0;
      this.selfBlocksDestroyed = 0;
      this.selfDamageDealt = 0;
      this.lanMatchStatsOverride = null;
      this.isHost = true;
      this.roundNumber = 1;
      this.playerRounds = 0;
      this.rivalRounds = 0;
      this.teamRounds = [0, 0];
      this.parryCount = 0;
      this.matchWinner = null;
      this.roundWinnerLabel = null;
      this.matchWinnerLabel = null;
      this.feed = [];
      this.syncLocalWizardAccent();

      this.clearRemoteWizards();
      this.ensureSoloAiWizard();
      this.resetRoundEntities(0, false);
      this.phase = 'playing';
      this.syncViewVisibility();
      this.pushFeed('Duel begun — Parry, use Volley [R] / Bulwark [C], or toggle 3P [V]!', '#f59e0b');
      this.requestPointerLockSafe();
      this.emitHud();
    };

    void this.loadArenaAsync(targetArena, {
      showOverlay: true,
      onComplete: finalizeSoloStart,
    });
  }

  public connectLan(
    action: 'host' | 'join',
    wizardName: string,
    code?: string,
    serverUrl?: string,
    opts?: {
      arenaId?: ArenaId;
      lanMode?: LanMatchMode;
      eventsEnabled?: boolean;
    }
  ): void {
    this.disconnectLan();
    sanctumAudio.unlock();
    this.selfName = wizardName.trim() || 'Archmage';
    const wsUrl = buildWsUrl(serverUrl);

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: action === 'host' ? 'room:host' : 'room:join',
            name: this.selfName,
            code: code ?? '',
            arenaId: opts?.arenaId ?? this.arenaId,
            lanMode: opts?.lanMode ?? this.lanMode,
            eventsEnabled: opts?.eventsEnabled ?? this.eventsEnabled,
          })
        );
      };

      ws.onmessage = (ev) => {
        this.handleLanMessage(String(ev.data));
      };

      ws.onerror = () => {
        this.callbacks.onLanStatus?.({
          connected: false,
          roomCode: null,
          error: 'Could not reach LAN arena server.',
        });
      };

      ws.onclose = () => {
        if (this.mode === 'lan' && this.phase !== 'title') {
          this.pushFeed('Disconnected from LAN sanctum.', '#f87171');
          this.emitHud();
        }
        this.callbacks.onLanStatus?.({
          connected: false,
          roomCode: null,
        });
      };
    } catch {
      this.callbacks.onLanStatus?.({
        connected: false,
        roomCode: null,
        error: 'WebSocket connection failed.',
      });
    }
  }

  public updateLanConfig(cfg: {
    arenaId?: ArenaId;
    lanMode?: LanMatchMode;
    eventsEnabled?: boolean;
  }): void {
    if (this.mode !== 'lan' || !this.isHost || this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'room:config',
        arenaId: cfg.arenaId ?? this.arenaId,
        lanMode: cfg.lanMode ?? this.lanMode,
        eventsEnabled: cfg.eventsEnabled ?? this.eventsEnabled,
      })
    );
  }

  public swapLanTeam(): void {
    if (this.mode !== 'lan' || this.lanMode !== 'teams' || this.ws?.readyState !== WebSocket.OPEN) {
      return;
    }
    this.ws.send(JSON.stringify({ type: 'room:swap_team' }));
  }

  public disconnectLan(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.roomCode = null;
    this.selfLanId = null;
    this.isHost = false;
  }

  public returnToTitle(): void {
    this.disconnectLan();
    this.exitPointerLockSafe();
    this.resetMovementAndInputState();
    this.phase = 'title';
    this.mode = 'solo';
    if (this.fpHands) this.fpHands.root.visible = false;
    if (this.localWizardRig) this.localWizardRig.root.visible = false;
    this.pendingVolleyShots = 0;
    this.clearProjectiles();
    this.clearNovas();
    this.clearMeteors();
    this.clearPowerups();
    this.activeEvent = null;
    this.buffs = { overdrive: 0, aether: 0, zephyr: 0 };
    this.applyArenaTheme(this.arenaId);
    this.clearRemoteWizards();
    void this.loadArenaAsync(this.arenaId, {
      showOverlay: false,
      onComplete: () => {
        if (this.phase !== 'title') return;
        const ai = this.ensureSoloAiWizard();
        ai.pos.set(0, groundHeightAt(0, -10, this.arenaId), -10);
        ai.targetPos.copy(ai.pos);
        ai.rig.root.position.copy(ai.pos);
      },
    });
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.phase = paused ? 'paused' : 'playing';
    if (paused) {
      this.resetMovementAndInputState();
      this.exitPointerLockSafe();
    } else {
      this.requestPointerLockSafe();
    }
    this.emitHud();
  }

  public requestRematch(): void {
    if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'room:rematch' }));
    } else {
      this.startSoloMatch(this.arenaId, this.eventsEnabled);
    }
  }

  public selectSlot(index: number): void {
    if (index < 0 || index > 2) return;
    this.activeSlot = index;
    this.syncHandGems();
    this.emitHud();
  }

  public cycleWeaveRune(hand: 'left' | 'right'): void {
    const slot = this.grimoire[this.activeSlot];
    const current = hand === 'left' ? slot.runeA : slot.runeB;
    const next = RUNE_ORDER[(RUNE_ORDER.indexOf(current) + 1) % RUNE_ORDER.length];
    if (hand === 'left') slot.runeA = next;
    else slot.runeB = next;
    this.computedSpells[this.activeSlot] = computeSpell(slot);
    this.syncHandGems();
    sanctumAudio.playWardRaise();
    this.callbacks.onGrimoireChange?.([
      { ...this.grimoire[0] },
      { ...this.grimoire[1] },
      { ...this.grimoire[2] },
    ]);
    this.emitHud();
  }

  public setCameraSettings(opts: {
    sensitivity: number;
    deadzone?: number;
    smoothing: number;
    invertY: boolean;
    perspective?: CameraPerspective;
  }): void {
    this.lookSensitivity = THREE.MathUtils.clamp(opts.sensitivity, 0.2, 3.5);
    if (typeof opts.deadzone === 'number') {
      this.lookDeadzone = THREE.MathUtils.clamp(opts.deadzone, 0, 24);
    }
    this.lookSmoothing = THREE.MathUtils.clamp(opts.smoothing, 0, 1);
    this.invertY = Boolean(opts.invertY);
    if (opts.perspective === 'first' || opts.perspective === 'third') {
      this.cameraPerspective = opts.perspective;
      this.syncViewVisibility();
    }
  }

  public setCameraPerspective(perspective: CameraPerspective): void {
    if (this.cameraPerspective === perspective) return;
    this.cameraPerspective = perspective;
    this.syncViewVisibility();
    this.emitHud();
  }

  public toggleCameraPerspective(): CameraPerspective {
    const next: CameraPerspective = this.cameraPerspective === 'first' ? 'third' : 'first';
    this.setCameraPerspective(next);
    return next;
  }

  private syncLocalWizardAccent(): void {
    if (!this.localWizardRig) return;
    const accent =
      this.mode === 'lan' && this.lanMode === 'teams'
        ? TEAM_ACCENTS[this.selfTeam]
        : 0xf59e0b;
    this.localWizardRig.accentClothMat.color.setHex(accent);
  }

  private syncViewVisibility(): void {
    const isPlayingAlive =
      (this.phase === 'playing' || this.phase === 'paused' || this.phase === 'round_over') &&
      this.selfAlive;
    const showThird = isPlayingAlive && (this.cameraPerspective === 'third' || this.camThirdBlend > 0.16);
    if (this.fpHands) {
      this.fpHands.root.visible = isPlayingAlive && !showThird;
    }
    if (this.localWizardRig) {
      this.localWizardRig.root.visible = showThird;
    }
  }

  public setDeviceSettings(opts: {
    hapticsEnabled: boolean;
    gyroEnabled: boolean;
    gyroSensitivity: number;
    graphicsQuality: GraphicsQuality;
  }): void {
    this.hapticsEnabled = Boolean(opts.hapticsEnabled);
    this.gyroEnabled = Boolean(opts.gyroEnabled);
    this.gyroSensitivity = THREE.MathUtils.clamp(opts.gyroSensitivity, 0.2, 2.5);
    if (this.graphicsQuality !== opts.graphicsQuality) {
      this.graphicsQuality = opts.graphicsQuality;
      this.applyGraphicsQuality();
    }
  }

  // Android / Touch Input Bridges
  public setTouchMove(nx: number, ny: number): void {
    this.lastTouchActivity = performance.now();
    if (this.phase !== 'playing' || !this.selfAlive || this.isLoadingArena) {
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      return;
    }
    this.touchMoveX = THREE.MathUtils.clamp(nx, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  public addTouchLook(dx: number, dy: number): void {
    this.lastTouchActivity = performance.now();
    if (this.phase !== 'playing' || !this.selfAlive || this.isLoadingArena) return;
    let cdx = THREE.MathUtils.clamp(dx, -110, 110);
    let cdy = THREE.MathUtils.clamp(dy, -110, 110);

    const rawMag = Math.hypot(cdx, cdy);
    const microDeadzone = this.lookDeadzone * 0.14;
    if (rawMag <= microDeadzone) return;
    if (microDeadzone > 0 && rawMag > 0) {
      const scale = (rawMag - microDeadzone) / rawMag;
      cdx *= scale;
      cdy *= scale;
    }

    const mag = Math.hypot(cdx, cdy);
    const accel = 1 + Math.min(0.65, mag * 0.018);
    const sens = 0.0044 * this.lookSensitivity * accel;
    const ySign = this.invertY ? -1 : 1;

    this.targetYaw -= cdx * sens;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - cdy * sens * ySign,
      -Math.PI * 0.44,
      Math.PI * 0.44
    );

    if (this.lookSmoothing <= 0.02) {
      this.playerYaw = this.targetYaw;
      this.playerPitch = this.targetPitch;
    }
  }

  public triggerCastStart(): void {
    if (this.phase !== 'playing' || !this.selfAlive) return;
    sanctumAudio.unlock();
    if (this.slotCooldowns[this.activeSlot] > 0) return;
    this.isCharging = true;
    this.chargeTime = 0;
  }

  public triggerCastRelease(): void {
    if (!this.isCharging) return;
    this.isCharging = false;
    if (this.phase === 'playing' && this.selfAlive) {
      this.firePlayerSpell();
    }
    this.chargeTime = 0;
  }

  public triggerWard(): void {
    if (this.phase !== 'playing' || !this.selfAlive) return;
    sanctumAudio.unlock();
    if (this.wardCooldown > 0 || this.wardTimer > 0) return;
    this.wardTimer = this.wardDuration;
    this.wardElapsed = 0;
    this.wardCooldown = this.wardMaxCooldown;
    sanctumAudio.playWardRaise();
    this.emitHud();
  }

  public triggerBlink(): void {
    if (this.phase !== 'playing' || !this.selfAlive) return;
    sanctumAudio.unlock();
    if (this.blinkCooldown > 0) return;
    this.blinkCooldown = this.blinkMaxCooldown;
    this.blinkIframes = 0.28;
    this.fovKick = 11;
    sanctumAudio.playBlink();
    triggerHaptic('cast', this.hapticsEnabled);

    this.getMoveDirection(_v1);
    if (_v1.lengthSq() < 0.01) {
      _v1.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    }
    _v1.normalize();

    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, 0xc084fc, 14, 4.5);

    const totalDist = 6.8;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      this.playerPos.x += (_v1.x * totalDist) / steps;
      this.playerPos.z += (_v1.z * totalDist) / steps;
      this.resolveArenaAndBlockCollisions(this.playerPos, this.playerRadius);
    }
    this.playerPos.y = Math.max(
      this.playerPos.y,
      groundHeightAt(this.playerPos.x, this.playerPos.z, this.arenaId)
    );
    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, 0x38bdf8, 12, 4.0);
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.phase !== 'playing' || !this.selfAlive) return;
    this.jumpBufferTimer = 0.13;
  }

  /**
   * Separate Skill 1 (Key R / Touch Button): Starfall Volley
   * Rapid 3-bolt arcane barrage with zero mana cost & 7.5s cooldown.
   */
  public triggerSkillVolley(): void {
    if (this.phase !== 'playing' || !this.selfAlive || this.isLoadingArena) return;
    sanctumAudio.unlock();
    if (this.skill1Cooldown > 0) return;
    this.skill1Cooldown = this.skill1MaxCooldown;
    this.volleyRune = this.computedSpells[this.activeSlot].recipe.runeA;
    this.pendingVolleyShots = 3;
    this.volleyShotTimer = 0;
    this.recoilKick = 0.24;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
    sanctumAudio.playSkillVolley();
    triggerHaptic('cast', this.hapticsEnabled);
    this.pushFeed('Starfall Volley unleashed!', RUNE_META[this.volleyRune].color);
    this.emitHud();
  }

  /**
   * Separate Skill 2 (Key C / Touch Button): Runic Bulwark
   * Summons a destructible stone barrier ahead, grants +22 temporary Shield,
   * and emits a defensive shockwave pushing nearby rivals away (11s cooldown).
   */
  public triggerSkillBulwark(): void {
    if (this.phase !== 'playing' || !this.selfAlive || this.isLoadingArena) return;
    sanctumAudio.unlock();
    if (this.skill2Cooldown > 0) return;
    this.skill2Cooldown = this.skill2MaxCooldown;
    this.recoilKick = 0.26;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
    this.playerShield = Math.min(this.playerMaxShield, this.playerShield + 22);
    sanctumAudio.playSkillBulwark();
    triggerHaptic('pickup', this.hapticsEnabled);

    _fwd.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw)).normalize();
    const bx = this.playerPos.x + _fwd.x * 3.8;
    const bz = this.playerPos.z + _fwd.z * 3.8;
    if (Math.hypot(bx, bz) < ARENA_RADIUS - 2.0) {
      const bp: DestructibleBlueprint = {
        id: `bulwark-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        kind: 'bastion',
        x: bx,
        y: groundHeightAt(bx, bz, this.arenaId),
        z: bz,
        width: 3.5,
        height: 2.35,
        depth: 0.92,
        rotY: this.playerYaw,
        maxHp: 110,
        hp: 110,
        destroyed: false,
      };
      this.spawnSingleDestructible(bp);
      if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'block:spawn', block: bp }));
      }
    }

    // Defensive close-range pulse ring
    this.spawnNovaRing(this.playerPos, 4.4, 0x38bdf8, 0xfacc15);
    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, 0x38bdf8, 22, 6.5);
    for (const target of this.remoteWizards.values()) {
      if (!target.alive) continue;
      if (this.mode === 'lan' && this.lanMode === 'teams' && target.team === this.selfTeam) continue;
      const dx = target.pos.x - this.playerPos.x;
      const dz = target.pos.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 4.8 && d > 0.01) {
        const push = (1 - d / 4.8) * 11;
        target.vel.x += (dx / d) * push;
        target.vel.z += (dz / d) * push;
      }
    }

    if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'skill:bulwark' }));
    }
    this.pushFeed('Runic Bulwark raised (+22 Shield)!', '#38bdf8');
    this.emitHud();
  }

  public requestPointerLockSafe(): void {
    try {
      const el = this.renderer.domElement;
      if (el && el.requestPointerLock && !('ontouchstart' in window)) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Drag-look fallback handles seamlessly
          });
        }
      }
    } catch {
      // ignore
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  // ==================== LAN MULTIPLAYER HANDLERS (UP TO 4 PLAYERS) ====================

  private handleLanMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    const type = String(msg.type ?? '');

    if (type === 'pong') {
      const sent = Number(msg.ts ?? 0);
      if (sent > 0) this.pingMs = Math.round(performance.now() - sent);
      return;
    }

    if (type === 'room:error') {
      this.callbacks.onLanStatus?.({
        connected: false,
        roomCode: null,
        error: String(msg.message ?? 'Could not join room.'),
      });
      return;
    }

    if (type === 'room:joined') {
      this.resetMovementAndInputState();
      this.mode = 'lan';
      this.roomCode = String(msg.code ?? '');
      this.selfLanId = String(msg.selfId ?? '');
      this.selfSlotIndex = Number(msg.slotIndex ?? 0);
      this.selfTeam = Number(msg.team ?? 0) === 1 ? 1 : 0;
      this.isHost = Boolean(msg.isHost);
      this.lanMode = msg.lanMode === 'teams' ? 'teams' : 'ffa';
      this.eventsEnabled = msg.eventsEnabled !== false;
      this.roundNumber = Number(msg.roundNumber ?? 1);
      const tr = msg.teamRounds as [number, number] | undefined;
      this.teamRounds = tr && tr.length === 2 ? [Number(tr[0]), Number(tr[1])] : [0, 0];
      this.playerRounds = 0;
      this.rivalRounds = 0;
      this.selfKills = 0;
      this.selfShotsFired = 0;
      this.selfShotsHit = 0;
      this.selfBlocksDestroyed = 0;
      this.selfDamageDealt = 0;
      this.parryCount = 0;
      this.skill1Cooldown = 0;
      this.skill2Cooldown = 0;
      this.pendingVolleyShots = 0;
      this.lanMatchStatsOverride = null;
      this.matchWinner = null;
      this.roundWinner = null;
      this.roundWinnerLabel = null;
      this.matchWinnerLabel = null;
      this.feed = [];
      this.buffs = { overdrive: 0, aether: 0, zephyr: 0 };

      const arenaId = sanitizeArenaId(msg.arenaId);
      const blocks =
        (msg.blocks as DestructibleBlueprint[]) ?? createInitialArenaBlocks(arenaId);
      const puList = (msg.powerups as PowerUpState[]) ?? [];
      const rawActiveEvent = msg.activeEvent;
      const players = (msg.players as Array<Record<string, unknown>>) ?? [];

      this.clearProjectiles();
      this.clearNovas();
      this.clearMeteors();
      this.clearPowerups();
      this.clearRemoteWizards();

      this.callbacks.onLanStatus?.({
        connected: true,
        roomCode: this.roomCode,
        playersCount: players.length,
      });

      void this.loadArenaAsync(arenaId, {
        blocksOverride: blocks,
        showOverlay: true,
        onComplete: () => {
          for (const pu of puList) {
            this.spawnPowerupVisual(pu);
          }

          if (rawActiveEvent && typeof rawActiveEvent === 'object') {
            const ae = rawActiveEvent as Record<string, unknown>;
            this.activeEvent = {
              kind: String(ae.kind ?? 'low_gravity') as ArenaEventKind,
              remaining: Number(ae.remaining ?? 10),
              duration: Number(ae.duration ?? 15),
            };
          } else {
            this.activeEvent = null;
          }

          const sp = SPAWN_POINTS[this.selfSlotIndex % SPAWN_POINTS.length];
          this.playerPos.set(sp.x, groundHeightAt(sp.x, sp.z, this.arenaId), sp.z);
          this.playerVel.set(0, 0, 0);
          this.playerYaw = sp.yaw;
          this.targetYaw = sp.yaw;
          this.playerPitch = 0;
          this.targetPitch = 0;
          this.playerHp = this.playerMaxHp;
          this.playerShield = 0;
          this.playerMana = this.playerMaxMana;
          this.selfAlive = true;

          for (const p of players) {
            const pid = String(p.id ?? '');
            if (pid === this.selfLanId) {
              this.selfName = String(p.name ?? this.selfName);
              this.playerHp = Number(p.hp ?? 100);
              this.playerShield = Number(p.shield ?? 0);
              this.selfAlive = p.alive !== false;
              this.playerRounds = Number(p.roundsWon ?? 0);
              this.selfKills = Number(p.kills ?? 0);
              this.selfShotsFired = Number(p.shotsFired ?? 0);
              this.selfShotsHit = Number(p.shotsHit ?? 0);
              this.selfBlocksDestroyed = Number(p.blocksDestroyed ?? 0);
              this.parryCount = Number(p.parries ?? 0);
              this.selfDamageDealt = Number(p.damageDealt ?? 0);
            } else if (pid) {
              this.applyRemotePlayerRecord(p);
            }
          }

          this.phase = 'playing';
          this.syncLocalWizardAccent();
          this.syncViewVisibility();
          this.pushFeed(`Joined LAN Arena ${this.roomCode}`, '#38bdf8');
          this.requestPointerLockSafe();
          this.emitHud();
        },
      });
      return;
    }

    if (type === 'player:joined') {
      const p = msg.player as Record<string, unknown>;
      if (p && String(p.id) !== this.selfLanId) {
        const actor = this.applyRemotePlayerRecord(p);
        this.pushFeed(`${actor.name} entered the Sanctum!`, '#f59e0b');
        this.emitHud();
      }
      return;
    }

    if (type === 'player:left') {
      const id = String(msg.id ?? '');
      const existing = this.remoteWizards.get(id);
      if (existing) {
        this.scene.remove(existing.rig.root);
        disposeObject3D(existing.rig.root);
        this.remoteWizards.delete(id);
        this.pushFeed(`${existing.name} left the Sanctum.`, '#f87171');
      }
      if (msg.hostId) {
        const newHostId = String(msg.hostId);
        this.isHost = newHostId === this.selfLanId;
        for (const w of this.remoteWizards.values()) {
          w.isHost = w.id === newHostId;
        }
      }
      this.emitHud();
      return;
    }

    if (type === 'player:team') {
      const id = String(msg.id ?? '');
      const team: 0 | 1 = Number(msg.team ?? 0) === 1 ? 1 : 0;
      if (id === this.selfLanId) {
        this.selfTeam = team;
        this.syncLocalWizardAccent();
      } else {
        const w = this.remoteWizards.get(id);
        if (w) {
          w.team = team;
          updateWizardNameplate(w.rig, w.name, this.getAccentColor(w.slotIndex, team));
        }
      }
      this.emitHud();
      return;
    }

    if (type === 'player:state') {
      const w = this.remoteWizards.get(String(msg.id ?? ''));
      if (!w) return;
      w.targetPos.set(
        Number(msg.x ?? w.targetPos.x),
        Number(msg.y ?? w.targetPos.y),
        Number(msg.z ?? w.targetPos.z)
      );
      w.targetYaw = Number(msg.yaw ?? w.targetYaw);
      w.pitch = Number(msg.pitch ?? w.pitch);
      w.warding = Boolean(msg.warding);
      w.charging = Number(msg.charging ?? 0);
      if (typeof msg.activeRune === 'string') {
        w.activeRune = msg.activeRune as RuneType;
      }
      return;
    }

    if (type === 'spell:cast' || type === 'spell:parry') {
      const originArr = msg.origin as [number, number, number];
      const velArr = msg.velocity as [number, number, number];
      const recipe = msg.recipe as SpellRecipe;
      if (!originArr || !velArr || !recipe) return;
      const spell = computeSpell(recipe);
      const origin = new THREE.Vector3(originArr[0], originArr[1], originArr[2]);
      const vel = new THREE.Vector3(velArr[0], velArr[1], velArr[2]);
      const ownerId = String(msg.ownerId ?? 'remote');
      const ownerTeam: 0 | 1 = Number(msg.ownerTeam ?? 1) === 1 ? 1 : 0;
      const caster = this.remoteWizards.get(ownerId);
      if (caster) {
        caster.castRecoil = 0.3;
        if (type === 'spell:cast') caster.shotsFired += 1;
        else caster.parries += 1;
      }
      this.spawnProjectile(
        'remote',
        ownerId,
        ownerTeam,
        spell,
        origin,
        vel,
        Number(msg.charge ?? 0),
        type === 'spell:parry'
      );
      sanctumAudio.playCast(spell.recipe.runeA, Number(msg.charge ?? 0));
      return;
    }

    if (type === 'spell:nova') {
      const originArr = msg.origin as [number, number, number];
      if (!originArr) return;
      const ownerId = String(msg.ownerId ?? '');
      const caster = this.remoteWizards.get(ownerId);
      if (caster) {
        caster.castRecoil = 0.34;
        caster.shotsFired += 1;
      }
      this.spawnNovaRing(
        new THREE.Vector3(originArr[0], originArr[1], originArr[2]),
        Number(msg.radius ?? 8),
        Number(msg.primaryHex ?? 0xec4899),
        Number(msg.secondaryHex ?? 0xff642e)
      );
      sanctumAudio.playImpact(true, false);
      return;
    }

    if (type === 'block:update') {
      const blockId = String(msg.blockId ?? '');
      const vis = this.destructibles.get(blockId);
      if (!vis) return;
      const wasDestroyed = vis.blueprint.destroyed;
      vis.blueprint.hp = Number(msg.hp ?? vis.blueprint.hp);
      vis.blueprint.destroyed = Boolean(msg.destroyed);
      vis.hitFlash = 0.2;
      if (vis.blueprint.destroyed && !wasDestroyed) {
        const attackerId = String(msg.attackerId ?? '');
        if (attackerId === this.selfLanId) {
          this.selfBlocksDestroyed += 1;
        } else if (attackerId) {
          const w = this.remoteWizards.get(attackerId);
          if (w) w.blocksDestroyed += 1;
        }
        this.shatterDestructibleVisual(vis, (msg.rune as RuneType) ?? 'ignis');
      } else {
        this.updateBlockDamageVisual(vis);
      }
      return;
    }

    if (type === 'block:spawn') {
      const bp = msg.block as DestructibleBlueprint;
      if (bp) this.spawnSingleDestructible(bp);
      return;
    }

    if (type === 'powerup:spawn') {
      const pu = msg.powerup as PowerUpState | undefined;
      if (pu) {
        this.spawnPowerupVisual(pu);
        this.pushFeed(`Relic appeared: ${pu.kind.toUpperCase()}`, POWERUP_COLORS[pu.kind].hex);
      }
      return;
    }

    if (type === 'powerup:claimed') {
      const id = String(msg.id ?? '');
      const playerId = String(msg.playerId ?? '');
      const playerName = String(msg.playerName ?? 'Wizard');
      const kind = String(msg.kind ?? 'aegis') as PowerUpKind;
      this.removePowerupVisual(id);

      if (playerId === this.selfLanId) {
        this.playerHp = Number(msg.hp ?? this.playerHp);
        this.playerShield = Number(msg.shield ?? this.playerShield);
        this.applyLocalBuffEffect(kind);
        sanctumAudio.playPickup();
        triggerHaptic('pickup', this.hapticsEnabled);
        this.pushFeed(`Claimed ${kind.toUpperCase()} Relic!`, POWERUP_COLORS[kind].hex);
      } else {
        const w = this.remoteWizards.get(playerId);
        if (w) {
          w.hp = Number(msg.hp ?? w.hp);
          w.shield = Number(msg.shield ?? w.shield);
        }
        this.pushFeed(`${playerName} claimed ${kind.toUpperCase()}!`, POWERUP_COLORS[kind].hex);
      }
      this.emitHud();
      return;
    }

    if (type === 'event:start') {
      const kind = String(msg.kind ?? 'low_gravity') as ArenaEventKind;
      const duration = Number(msg.duration ?? 16);
      this.activeEvent = { kind, remaining: duration, duration };
      sanctumAudio.playArenaEvent(kind);
      if (kind === 'sanctum_quake') {
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.6);
        triggerHaptic('quake', this.hapticsEnabled);
      }
      this.pushFeed(`EVENT: ${kind.replace('_', ' ').toUpperCase()}!`, '#f59e0b');
      this.emitHud();
      return;
    }

    if (type === 'event:end') {
      this.activeEvent = null;
      this.emitHud();
      return;
    }

    if (type === 'event:meteor') {
      this.spawnMeteorTelegraph(
        Number(msg.x ?? 0),
        Number(msg.y ?? 0),
        Number(msg.z ?? 0),
        Number(msg.radius ?? 4.2),
        Number(msg.delaySec ?? 1.55),
        false
      );
      return;
    }

    if (type === 'player:hp') {
      const targetId = String(msg.targetId ?? '');
      const attackerId = String(msg.attackerId ?? '');
      const hp = Number(msg.hp ?? 100);
      const shield = Number(msg.shield ?? 0);
      const alive = msg.alive !== false && hp > 0;
      const dmg = Number(msg.damage ?? 0);

      // Lifesteal healer feedback
      if (msg.healerId && Number.isFinite(Number(msg.healerHp))) {
        const healerId = String(msg.healerId);
        if (healerId === this.selfLanId) {
          this.playerHp = Number(msg.healerHp);
        } else {
          const hw = this.remoteWizards.get(healerId);
          if (hw) hw.hp = Number(msg.healerHp);
        }
      }

      if (targetId === this.selfLanId) {
        this.playerHp = hp;
        this.playerShield = shield;
        this.selfAlive = alive;
        if (!alive) {
          this.syncViewVisibility();
          this.resetMovementAndInputState();
        }
        if (dmg > 0) {
          this.playerHitFlash = 0.25;
          this.damageFlash = Math.min(1, this.damageFlash + 0.65);
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
          sanctumAudio.playHitConfirm(true);
          triggerHaptic('damage', this.hapticsEnabled);
          const kb = msg.knockback as [number, number, number] | undefined;
          if (kb) {
            this.playerVel.x += kb[0];
            this.playerVel.y += kb[1];
            this.playerVel.z += kb[2];
          }
          if (attackerId && attackerId !== this.selfLanId) {
            const att = this.remoteWizards.get(attackerId);
            if (att) {
              att.shotsHit += 1;
              att.damageDealt += dmg;
            }
          }
        }
      } else {
        const target = this.remoteWizards.get(targetId);
        if (target) {
          const wasAlive = target.alive;
          target.hp = hp;
          target.shield = shield;
          target.alive = alive;
          if (dmg > 0) {
            target.hitFlash = 0.24;
          }
          if (attackerId === this.selfLanId && dmg > 0) {
            this.selfDamageDealt += dmg;
            this.hitMarkerTimer = 0.24;
            sanctumAudio.playHitConfirm(false);
            triggerHaptic('hit', this.hapticsEnabled);
            this.pushFeed(`Hit ${target.name} for ${Math.round(dmg)}`, '#fbbf24');
            if (wasAlive && !alive) {
              this.selfKills += 1;
              this.spawnBurst(target.pos.x, target.pos.y + 1.1, target.pos.z, 0xf59e0b, 28, 9);
            }
          } else if (dmg > 0) {
            const att = this.remoteWizards.get(attackerId);
            if (att) {
              att.shotsHit += 1;
              att.damageDealt += dmg;
            }
            if (wasAlive && !alive) {
              this.spawnBurst(target.pos.x, target.pos.y + 1.1, target.pos.z, 0xf59e0b, 24, 8);
            }
          }
        }
      }
      this.emitHud();
      return;
    }

    if (type === 'round:over') {
      const winnerId = msg.winnerId ? String(msg.winnerId) : null;
      const winnerTeam = typeof msg.winnerTeam === 'number' ? msg.winnerTeam : null;
      const winnerLabel = msg.winnerLabel ? String(msg.winnerLabel) : null;
      const matchOver = Boolean(msg.matchOver);
      const tr = msg.teamRounds as [number, number] | undefined;
      if (tr && tr.length === 2) {
        this.teamRounds = [Number(tr[0]), Number(tr[1])];
      }
      const scores =
        (msg.scores as Array<{
          id: string;
          name?: string;
          slotIndex?: number;
          team?: number;
          roundsWon: number;
          kills?: number;
          shotsFired?: number;
          shotsHit?: number;
          blocksDestroyed?: number;
          parries?: number;
          damageDealt?: number;
        }>) ?? [];
      const parsedStats: PlayerMatchStats[] = [];
      for (const s of scores) {
        const shotsFired = Number(s.shotsFired ?? 0);
        const shotsHit = Number(s.shotsHit ?? 0);
        const accuracy =
          shotsFired > 0 ? Math.min(100, Math.round((shotsHit / shotsFired) * 100)) : 0;
        if (s.id === this.selfLanId) {
          this.playerRounds = s.roundsWon;
          if (typeof s.kills === 'number') this.selfKills = s.kills;
          if (typeof s.shotsFired === 'number') this.selfShotsFired = s.shotsFired;
          if (typeof s.shotsHit === 'number') this.selfShotsHit = s.shotsHit;
          if (typeof s.blocksDestroyed === 'number') this.selfBlocksDestroyed = s.blocksDestroyed;
          if (typeof s.parries === 'number') this.parryCount = s.parries;
          if (typeof s.damageDealt === 'number') this.selfDamageDealt = s.damageDealt;
          parsedStats.push({
            id: s.id,
            name: String(s.name ?? this.selfName),
            slotIndex: Number(s.slotIndex ?? this.selfSlotIndex),
            team: Number(s.team ?? this.selfTeam) === 1 ? 1 : 0,
            isSelf: true,
            roundsWon: s.roundsWon,
            kills: this.selfKills,
            shotsFired: this.selfShotsFired,
            shotsHit: this.selfShotsHit,
            accuracy,
            blocksDestroyed: this.selfBlocksDestroyed,
            parries: this.parryCount,
            damageDealt: Math.round(this.selfDamageDealt),
          });
        } else {
          const w = this.remoteWizards.get(s.id);
          if (w) {
            w.roundsWon = s.roundsWon;
            if (typeof s.kills === 'number') w.kills = s.kills;
            if (typeof s.shotsFired === 'number') w.shotsFired = s.shotsFired;
            if (typeof s.shotsHit === 'number') w.shotsHit = s.shotsHit;
            if (typeof s.blocksDestroyed === 'number') w.blocksDestroyed = s.blocksDestroyed;
            if (typeof s.parries === 'number') w.parries = s.parries;
            if (typeof s.damageDealt === 'number') w.damageDealt = s.damageDealt;
          }
          parsedStats.push({
            id: s.id,
            name: String(s.name ?? w?.name ?? 'Rival Wizard'),
            slotIndex: Number(s.slotIndex ?? w?.slotIndex ?? 1),
            team: Number(s.team ?? w?.team ?? 1) === 1 ? 1 : 0,
            isSelf: false,
            roundsWon: s.roundsWon,
            kills: Number(s.kills ?? w?.kills ?? 0),
            shotsFired,
            shotsHit,
            accuracy,
            blocksDestroyed: Number(s.blocksDestroyed ?? w?.blocksDestroyed ?? 0),
            parries: Number(s.parries ?? w?.parries ?? 0),
            damageDealt: Math.round(Number(s.damageDealt ?? w?.damageDealt ?? 0)),
          });
        }
      }

      const won =
        this.lanMode === 'teams'
          ? winnerTeam === this.selfTeam
          : winnerId === this.selfLanId;
      this.roundWinner =
        winnerId || winnerTeam !== null ? (won ? 'player' : 'rival') : 'draw';
      this.roundWinnerLabel = winnerLabel;
      this.resetMovementAndInputState();
      sanctumAudio.playRoundEnd(won);
      if (matchOver) {
        if (parsedStats.length > 0) {
          this.lanMatchStatsOverride = parsedStats;
        }
        this.matchWinner = won ? 'player' : 'rival';
        this.matchWinnerLabel = winnerLabel;
        this.phase = 'match_over';
        this.exitPointerLockSafe();
      } else {
        this.phase = 'round_over';
      }
      this.emitHud();
      return;
    }

    if (type === 'round:start') {
      this.resetMovementAndInputState();
      this.roundNumber = Number(msg.roundNumber ?? 1);
      const newArena = sanitizeArenaId(msg.arenaId ?? this.arenaId);
      const arenaChanged = newArena !== this.arenaId;
      if (msg.lanMode === 'teams' || msg.lanMode === 'ffa') {
        this.lanMode = msg.lanMode;
      }
      if (typeof msg.eventsEnabled === 'boolean') {
        this.eventsEnabled = msg.eventsEnabled;
      }
      const tr = msg.teamRounds as [number, number] | undefined;
      if (tr && tr.length === 2) {
        this.teamRounds = [Number(tr[0]), Number(tr[1])];
      }

      const blocks =
        (msg.blocks as DestructibleBlueprint[]) ?? createInitialArenaBlocks(newArena);
      const puList = (msg.powerups as PowerUpState[]) ?? [];
      const players = (msg.players as Array<Record<string, unknown>>) ?? [];

      this.clearProjectiles();
      this.clearNovas();
      this.clearMeteors();
      this.clearPowerups();
      this.activeEvent = null;
      this.buffs = { overdrive: 0, aether: 0, zephyr: 0 };
      this.pendingVolleyShots = 0;
      this.lanMatchStatsOverride = null;

      void this.loadArenaAsync(newArena, {
        blocksOverride: blocks,
        showOverlay: arenaChanged,
        onComplete: () => {
          for (const pu of puList) this.spawnPowerupVisual(pu);

          const activeIds = new Set<string>();
          for (const p of players) {
            const pid = String(p.id ?? '');
            activeIds.add(pid);
            if (pid === this.selfLanId) {
              this.selfSlotIndex = Number(p.slotIndex ?? this.selfSlotIndex);
              this.selfTeam = Number(p.team ?? 0) === 1 ? 1 : 0;
              this.isHost = Boolean(p.isHost);
              this.playerPos.set(Number(p.x), Number(p.y), Number(p.z));
              this.playerVel.set(0, 0, 0);
              this.playerYaw = Number(p.yaw);
              this.targetYaw = Number(p.yaw);
              this.playerPitch = 0;
              this.targetPitch = 0;
              this.playerHp = Number(p.hp ?? 100);
              this.playerShield = Number(p.shield ?? 0);
              this.playerMana = this.playerMaxMana;
              this.selfAlive = true;
              this.playerRounds = Number(p.roundsWon ?? 0);
              this.selfKills = Number(p.kills ?? 0);
              this.selfShotsFired = Number(p.shotsFired ?? 0);
              this.selfShotsHit = Number(p.shotsHit ?? 0);
              this.selfBlocksDestroyed = Number(p.blocksDestroyed ?? 0);
              this.parryCount = Number(p.parries ?? 0);
              this.selfDamageDealt = Number(p.damageDealt ?? 0);
              this.slotCooldowns = [0, 0, 0];
              this.wardCooldown = 0;
              this.blinkCooldown = 0;
              this.skill1Cooldown = 0;
              this.skill2Cooldown = 0;
            } else if (pid) {
              const actor = this.applyRemotePlayerRecord(p);
              actor.rig.deathProgress = 0;
              actor.rig.root.visible = true;
            }
          }
          for (const id of Array.from(this.remoteWizards.keys())) {
            if (!activeIds.has(id)) {
              const w = this.remoteWizards.get(id)!;
              this.scene.remove(w.rig.root);
              disposeObject3D(w.rig.root);
              this.remoteWizards.delete(id);
            }
          }

          this.roundWinner = null;
          this.matchWinner = null;
          this.roundWinnerLabel = null;
          this.matchWinnerLabel = null;
          this.phase = 'playing';
          this.syncLocalWizardAccent();
          this.syncViewVisibility();
          this.pushFeed(`Round ${this.roundNumber} — Fight!`, '#f59e0b');
          this.emitHud();
        },
      });
    }
  }

  private applyRemotePlayerRecord(p: Record<string, unknown>): RemoteWizardActor {
    return this.upsertRemoteWizard({
      id: String(p.id),
      name: String(p.name ?? 'Rival Wizard'),
      slotIndex: Number(p.slotIndex ?? 1),
      team: Number(p.team ?? 1) === 1 ? 1 : 0,
      x: Number(p.x ?? 0),
      y: Number(p.y ?? 0.52),
      z: Number(p.z ?? -18.8),
      yaw: Number(p.yaw ?? Math.PI),
      hp: Number(p.hp ?? 100),
      maxHp: Number(p.maxHp ?? 100),
      shield: Number(p.shield ?? 0),
      alive: p.alive !== false,
      roundsWon: Number(p.roundsWon ?? 0),
      kills: Number(p.kills ?? 0),
      isHost: Boolean(p.isHost),
      shotsFired: Number(p.shotsFired ?? 0),
      shotsHit: Number(p.shotsHit ?? 0),
      blocksDestroyed: Number(p.blocksDestroyed ?? 0),
      parries: Number(p.parries ?? 0),
      damageDealt: Number(p.damageDealt ?? 0),
    });
  }

  // ==================== ROUND & EVENT DIRECTOR (SOLO) ====================

  private resetRoundEntities(playerSlot: number, rebuildBlocksAsync = true): void {
    this.resetMovementAndInputState();
    this.clearProjectiles();
    this.clearNovas();
    this.clearMeteors();
    this.clearPowerups();
    this.activeEvent = null;
    this.buffs = { overdrive: 0, aether: 0, zephyr: 0 };
    this.soloPowerupTimer = 8;
    this.soloEventTimer = 20;
    this.soloMeteorSpawnAccum = 0;

    if (rebuildBlocksAsync) {
      void this.loadArenaAsync(this.arenaId, { showOverlay: false });
    }

    const pSpawn = SPAWN_POINTS[playerSlot % SPAWN_POINTS.length];
    const rSpawn = SPAWN_POINTS[(playerSlot + 1) % SPAWN_POINTS.length];

    this.playerPos.set(pSpawn.x, groundHeightAt(pSpawn.x, pSpawn.z, this.arenaId), pSpawn.z);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = pSpawn.yaw;
    this.targetYaw = pSpawn.yaw;
    this.playerPitch = 0;
    this.targetPitch = 0;
    this.playerHp = this.playerMaxHp;
    this.playerShield = 0;
    this.playerMana = this.playerMaxMana;
    this.selfAlive = true;
    this.playerSlowTimer = 0;
    this.playerBurnTimer = 0;
    this.isCharging = false;
    this.chargeTime = 0;
    this.wardTimer = 0;
    this.wardCooldown = 0;
    this.blinkCooldown = 0;
    this.skill1Cooldown = 0;
    this.skill2Cooldown = 0;
    this.pendingVolleyShots = 0;
    this.volleyShotTimer = 0;
    this.playerHitFlash = 0;
    this.slotCooldowns = [0, 0, 0];

    const ai = this.ensureSoloAiWizard();
    ai.pos.set(rSpawn.x, groundHeightAt(rSpawn.x, rSpawn.z, this.arenaId), rSpawn.z);
    ai.prevPos.copy(ai.pos);
    ai.targetPos.copy(ai.pos);
    ai.vel.set(0, 0, 0);
    ai.yaw = rSpawn.yaw;
    ai.targetYaw = rSpawn.yaw;
    ai.hp = ai.maxHp;
    ai.shield = 0;
    ai.alive = true;
    ai.onGround = true;
    ai.warding = false;
    ai.charging = 0;
    ai.castRecoil = 0;
    ai.hitFlash = 0;
    ai.slowTimer = 0;
    ai.roundsWon = this.rivalRounds;
    ai.rig.deathProgress = 0;
    ai.rig.root.position.copy(ai.pos);
    ai.rig.root.visible = true;

    this.aiWindupTimer = 0;
    this.aiPendingSpell = null;
    this.aiCastCooldown = 1.6;
    this.aiWardTimer = 0;
    this.aiWardCooldown = 5.5;
    this.aiBlinkCooldown = 6.5;
    this.aiJumpCooldown = 2.6;
    this.aiSkillCooldown = 7.0;
    this.aiState = 'duel';
    this.aiStateTimer = 2.4;
    this.aiHasCoverGoal = false;
    this.aiOverdriveTimer = 0;
    this.aiZephyrTimer = 0;
    this.aiEvaluatedProjectiles.clear();
    this.roundTimer = 120;
    this.roundWinner = null;
    this.roundWinnerLabel = null;
    this.syncLocalWizardAccent();
    this.syncViewVisibility();
  }

  private finishSoloRound(winner: 'player' | 'rival' | 'draw'): void {
    if (this.phase !== 'playing') return;
    this.resetMovementAndInputState();
    this.roundWinner = winner;
    if (winner === 'player') {
      this.playerRounds += 1;
      this.roundWinnerLabel = this.selfName;
    } else if (winner === 'rival') {
      this.rivalRounds += 1;
      this.roundWinnerLabel = 'Archmage Valen';
    } else {
      this.roundWinnerLabel = null;
    }

    const ai = this.remoteWizards.get(this.soloAiId);
    if (ai) ai.roundsWon = this.rivalRounds;

    sanctumAudio.playRoundEnd(winner === 'player');

    if (this.playerRounds >= this.roundsToWin || this.rivalRounds >= this.roundsToWin) {
      this.matchWinner = this.playerRounds >= this.roundsToWin ? 'player' : 'rival';
      this.matchWinnerLabel = this.matchWinner === 'player' ? this.selfName : 'Archmage Valen';
      this.phase = 'match_over';
      this.exitPointerLockSafe();
    } else {
      this.phase = 'round_over';
      this.roundResetCountdown = 2.8;
    }
    this.emitHud();
  }

  private applyLocalBuffEffect(kind: PowerUpKind): void {
    if (kind === 'overdrive') {
      this.buffs.overdrive = 12;
    } else if (kind === 'aether') {
      this.buffs.aether = 10;
    } else if (kind === 'zephyr') {
      this.buffs.zephyr = 12;
    } else if (kind === 'aegis') {
      this.playerShield = Math.min(this.playerMaxShield, this.playerShield + 40);
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 25);
    }
  }

  private spawnSoloRelic(): void {
    if (this.powerups.size >= 3) return;
    const pads = getArenaRelicPads(this.arenaId);
    const openPads = pads.filter((pad) => {
      for (const vis of this.powerups.values()) {
        if (Math.hypot(vis.group.position.x - pad.x, vis.group.position.z - pad.z) < 2.2) {
          return false;
        }
      }
      return true;
    });
    if (openPads.length === 0) return;
    const pad = openPads[Math.floor(Math.random() * openPads.length)];
    const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
    const id = `solo_pu_${this.soloRelicSeq++}`;
    this.spawnPowerupVisual({
      id,
      kind,
      x: pad.x,
      y: groundHeightAt(pad.x, pad.z, this.arenaId),
      z: pad.z,
      active: true,
    });
    this.pushFeed(`Relic appeared: ${kind.toUpperCase()}`, POWERUP_COLORS[kind].hex);
  }

  private stepSoloArenaDirector(dt: number): void {
    if (!this.eventsEnabled) return;

    this.soloPowerupTimer -= dt;
    if (this.soloPowerupTimer <= 0) {
      this.soloPowerupTimer = 16;
      this.spawnSoloRelic();
    }

    if (this.activeEvent) {
      if (this.activeEvent.kind === 'meteor_storm') {
        this.soloMeteorSpawnAccum += dt;
        if (this.soloMeteorSpawnAccum >= 1.85) {
          this.soloMeteorSpawnAccum = 0;
          const ang = Math.random() * Math.PI * 2;
          const dist = 2 + Math.random() * (ARENA_RADIUS - 6);
          const mx = Math.cos(ang) * dist;
          const mz = Math.sin(ang) * dist;
          const my = groundHeightAt(mx, mz, this.arenaId);
          this.spawnMeteorTelegraph(mx, my, mz, 4.4, 1.55, true);
        }
      }
    } else {
      this.soloEventTimer -= dt;
      if (this.soloEventTimer <= 0) {
        this.soloEventTimer = 28;
        const kind = EVENT_KINDS[Math.floor(Math.random() * EVENT_KINDS.length)];
        const duration =
          kind === 'low_gravity'
            ? 18
            : kind === 'meteor_storm'
            ? 15
            : kind === 'mana_overcharge'
            ? 16
            : 10;
        this.activeEvent = { kind, remaining: duration, duration };
        sanctumAudio.playArenaEvent(kind);
        this.pushFeed(`EVENT: ${kind.replace('_', ' ').toUpperCase()}!`, '#f59e0b');

        if (kind === 'sanctum_quake') {
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
          triggerHaptic('quake', this.hapticsEnabled);
          // Crack up to 4 random destructibles & drop 2 relics
          const blocks = Array.from(this.destructibles.values()).filter(
            (v) => !v.blueprint.destroyed
          );
          for (let i = 0; i < Math.min(4, blocks.length); i++) {
            const pick = blocks[Math.floor(Math.random() * blocks.length)];
            pick.blueprint.hp = Math.max(0, pick.blueprint.hp - 48);
            pick.hitFlash = 0.25;
            if (pick.blueprint.hp <= 0) {
              pick.blueprint.destroyed = true;
              this.shatterDestructibleVisual(pick, 'terra');
            } else {
              this.updateBlockDamageVisual(pick);
            }
          }
          this.spawnSoloRelic();
          this.spawnSoloRelic();
        }
      }
    }
  }

  private stepPowerupsAndEvents(dt: number): void {
    // Decay personal buffs
    this.buffs.overdrive = Math.max(0, this.buffs.overdrive - dt);
    this.buffs.aether = Math.max(0, this.buffs.aether - dt);
    this.buffs.zephyr = Math.max(0, this.buffs.zephyr - dt);

    // Tick active event timer & subtle environmental mood
    if (this.activeEvent) {
      this.activeEvent.remaining = Math.max(0, this.activeEvent.remaining - dt);
      if (this.activeEvent.kind === 'sanctum_quake') {
        this.quakeShakeAccum += dt;
        if (this.quakeShakeAccum >= 1.2) {
          this.quakeShakeAccum = 0;
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.26);
        }
      }
      if (this.activeEvent.remaining <= 0) {
        this.activeEvent = null;
      }
    }

    // Smooth atmospheric tinting for active event
    if (this.scene.fog instanceof THREE.FogExp2 && this.scene.background instanceof THREE.Color) {
      let tintHex = this.baseFogColor.getHex();
      if (this.activeEvent) {
        if (this.activeEvent.kind === 'meteor_storm') tintHex = 0x3b1214;
        else if (this.activeEvent.kind === 'low_gravity') tintHex = 0x1c143d;
        else if (this.activeEvent.kind === 'mana_overcharge') tintHex = 0x0e283b;
        else if (this.activeEvent.kind === 'sanctum_quake') tintHex = 0x2e1e12;
      }
      _tmpColor.setHex(tintHex);
      this.scene.fog.color.lerp(_tmpColor, Math.min(1, dt * 2.5));
      this.scene.background.lerp(_tmpColor, Math.min(1, dt * 2.5));
    }

    // Animate 3D Power-Up Relics & check local player pickup
    for (const vis of Array.from(this.powerups.values())) {
      vis.core.rotation.y += dt * 1.9;
      vis.core.rotation.x += dt * 0.9;
      vis.core.position.y = 1.35 + Math.sin(this.elapsed * 3.1 + vis.group.position.x) * 0.16;
      vis.ring.rotation.x = Math.PI / 2 + Math.sin(this.elapsed * 2.2) * 0.35;
      vis.ring.rotation.z += dt * 2.1;

      if (this.phase === 'playing' && this.selfAlive) {
        const dist = Math.hypot(
          this.playerPos.x - vis.group.position.x,
          this.playerPos.z - vis.group.position.z
        );
        if (dist < 1.85) {
          if (this.mode === 'lan') {
            if (this.ws?.readyState === WebSocket.OPEN) {
              this.ws.send(JSON.stringify({ type: 'powerup:claim', id: vis.id }));
            }
            // Optimistically hide until server confirms to prevent double-claim spam
            this.removePowerupVisual(vis.id);
          } else {
            this.removePowerupVisual(vis.id);
            this.applyLocalBuffEffect(vis.kind);
            sanctumAudio.playPickup();
            triggerHaptic('pickup', this.hapticsEnabled);
            this.pushFeed(`Claimed ${vis.kind.toUpperCase()} Relic!`, POWERUP_COLORS[vis.kind].hex);
            this.emitHud();
          }
        }
      }
    }

    // Step active descending meteors
    for (let i = this.activeMeteors.length - 1; i >= 0; i--) {
      const m = this.activeMeteors[i];
      m.age += dt;
      const t = Math.min(1, m.age / m.delaySec);
      const y = THREE.MathUtils.lerp(m.startY, m.targetPos.y + 0.5, t * t);
      m.meteorMesh.position.set(m.targetPos.x, y, m.targetPos.z);
      m.meteorMesh.rotation.x += dt * 6;
      m.meteorMesh.rotation.y += dt * 8;
      m.ringMesh.scale.setScalar(0.55 + t * 0.45);
      m.ringMat.opacity = 0.35 + t * 0.55;

      if (m.age >= m.delaySec) {
        this.detonateMeteor(m);
        this.scene.remove(m.group);
        disposeObject3D(m.group);
        this.activeMeteors.splice(i, 1);
      }
    }

    // Step expanding Arcane Nova shockwaves
    for (let i = this.activeNovas.length - 1; i >= 0; i--) {
      const n = this.activeNovas[i];
      n.age += dt;
      const t = Math.min(1, n.age / n.duration);
      const easeOut = 1 - (1 - t) * (1 - t);
      const curRadius = 0.7 + easeOut * n.maxRadius;
      n.group.scale.set(curRadius, 1, curRadius);
      n.ringMat.opacity = (1 - t) * 0.92;
      n.discMat.opacity = (1 - t) * 0.34;
      if (n.age >= n.duration) {
        this.scene.remove(n.group);
        disposeObject3D(n.group);
        this.activeNovas.splice(i, 1);
      }
    }
  }

  private spawnMeteorTelegraph(
    x: number,
    y: number,
    z: number,
    radius: number,
    delaySec: number,
    localAuthoritative: boolean
  ): void {
    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff3b1f,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(radius * 0.78, radius, 28), ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(x, y + 0.08, z);
    group.add(ringMesh);

    const meteorMat = new THREE.MeshStandardMaterial({
      color: 0xffd7a8,
      emissive: 0xff4500,
      emissiveIntensity: 3.0,
      roughness: 0.3,
    });
    const meteorMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 0), meteorMat);
    const startY = y + 36;
    meteorMesh.position.set(x, startY, z);
    group.add(meteorMesh);

    this.scene.add(group);
    this.activeMeteors.push({
      group,
      meteorMesh,
      ringMesh,
      ringMat,
      targetPos: new THREE.Vector3(x, y, z),
      startY,
      radius,
      age: 0,
      delaySec,
      localAuthoritative,
    });
  }

  private detonateMeteor(m: ActiveMeteor): void {
    const p = m.targetPos;
    this.spawnBurst(p.x, p.y + 0.6, p.z, 0xff5514, 24, 9.0);
    this.spawnDebrisExplosion(p.x, p.y + 0.6, p.z, 0x7c3e26, 12);
    this.spawnFlash(p.x, p.y + 1.2, p.z, 0xff5514, 10, 0.32);
    sanctumAudio.playImpact(true, true);

    const camDist = this.playerPos.distanceTo(p);
    if (camDist < 24) {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45 * (1 - camDist / 26));
      triggerHaptic('quake', this.hapticsEnabled);
    }

    if (!m.localAuthoritative) return;

    // Solo authoritative meteor damage to destructible cover & wizards
    for (const vis of Array.from(this.destructibles.values())) {
      const bp = vis.blueprint;
      if (bp.destroyed) continue;
      if (Math.hypot(bp.x - p.x, bp.z - p.z) <= m.radius + 1.1) {
        bp.hp = Math.max(0, bp.hp - 62);
        vis.hitFlash = 0.25;
        if (bp.hp <= 0) {
          bp.destroyed = true;
          this.shatterDestructibleVisual(vis, 'ignis');
        } else {
          this.updateBlockDamageVisual(vis);
        }
      }
    }

    // Player hit check
    if (this.selfAlive && this.blinkIframes <= 0) {
      const d = Math.hypot(this.playerPos.x - p.x, this.playerPos.z - p.z);
      if (d <= m.radius + 0.4) {
        this.applyLocalPlayerDamage(24, 'Arcane Meteor', p, 10);
      }
    }

    // Solo AI hit check
    const ai = this.remoteWizards.get(this.soloAiId);
    if (ai && ai.alive) {
      const d = Math.hypot(ai.pos.x - p.x, ai.pos.z - p.z);
      if (d <= m.radius + 0.5) {
        ai.hp = Math.max(0, ai.hp - 26);
        ai.hitFlash = 0.25;
        if (ai.hp <= 0) {
          ai.alive = false;
          ai.rig.root.visible = false;
          this.pushFeed('Arcane Meteor banished Valen!', '#ff5514');
          this.finishSoloRound('player');
        }
      }
    }
  }

  private clearMeteors(): void {
    for (const m of this.activeMeteors) {
      this.scene.remove(m.group);
      disposeObject3D(m.group);
    }
    this.activeMeteors = [];
  }

  private clearNovas(): void {
    for (const n of this.activeNovas) {
      this.scene.remove(n.group);
      disposeObject3D(n.group);
    }
    this.activeNovas = [];
  }

  // ==================== SPELLCASTING, NOVA & PROJECTILES ====================

  private syncHandGems(): void {
    if (!this.fpHands) return;
    const spell = this.computedSpells[this.activeSlot];
    this.fpHands.leftGemMat.emissive.setHex(spell.primaryHex);
    this.fpHands.rightGemMat.emissive.setHex(spell.secondaryHex);
    this.fpHands.chargeCoreMat.emissive.setHex(spell.primaryHex);
  }

  private spawnNovaRing(
    origin: THREE.Vector3,
    maxRadius: number,
    primaryHex: number,
    secondaryHex: number
  ): void {
    const group = new THREE.Group();
    group.position.set(origin.x, origin.y + 0.95, origin.z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 8, 32), ringMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    const discMat = new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.35, 1.0, 28), discMat);
    disc.rotation.x = -Math.PI / 2;
    group.add(disc);

    this.scene.add(group);
    this.activeNovas.push({
      group,
      ringMat,
      discMat,
      age: 0,
      duration: 0.46,
      maxRadius,
    });
    this.spawnFlash(origin.x, origin.y + 1.2, origin.z, primaryHex, 9.5, 0.28);
  }

  private computeAimTargetPoint(out: THREE.Vector3): THREE.Vector3 {
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    _fwd.set(0, 0, -1).applyEuler(_euler).normalize();
    const camPos = this.camera.position;
    const maxDist = 65;
    const step = 0.85;
    for (let d = 2.0; d <= maxDist; d += step) {
      out.copy(camPos).addScaledVector(_fwd, d);
      // Check remote wizards first
      for (const w of this.remoteWizards.values()) {
        if (!w.alive || w.hp <= 0) continue;
        if (this.mode === 'lan' && this.lanMode === 'teams' && w.team === this.selfTeam) continue;
        const dist = Math.hypot(out.x - w.pos.x, out.y - (w.pos.y + 1.15), out.z - w.pos.z);
        if (dist < 1.15) return out;
      }
      if (this.checkPointInDestructible(out, 0.25)) return out;
      const gY = groundHeightAt(out.x, out.z, this.arenaId);
      if (out.y <= gY + 0.15 && Math.hypot(out.x, out.z) <= ARENA_RADIUS + 2) return out;
    }
    return out.copy(camPos).addScaledVector(_fwd, maxDist);
  }

  private fireVolleyBolt(shotIndex: number): void {
    const recipe: SpellRecipe = {
      id: 'starfall_volley',
      runeA: this.volleyRune,
      runeB: 'fulgur',
      shape: 'lance',
      augment: 'swiftcast',
    };
    const baseSpell = computeSpell(recipe);
    const volleySpell: ComputedSpell = {
      ...baseSpell,
      name: 'Starfall Volley',
      damage: 11,
      structureDamage: 16,
      blastRadius: 1.7,
      speed: 44,
      projectileRadius: 0.22,
      knockback: 3.5,
      isBeamLike: true,
    };

    this.selfShotsFired += 1;
    this.recoilKick = Math.max(this.recoilKick, 0.16);

    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    _fwd.set(0, 0, -1).applyEuler(_euler).normalize();
    _right.set(1, 0, 0).applyEuler(_euler).normalize();

    const spreadOffset = (shotIndex - 1) * 0.032;
    let origin: THREE.Vector3;
    let velocity: THREE.Vector3;

    if (this.camThirdBlend > 0.35) {
      this.computeAimTargetPoint(_aimTarget);
      origin = new THREE.Vector3(
        this.playerPos.x + _right.x * 0.48 + _fwd.x * 0.72,
        this.playerPos.y + 1.44,
        this.playerPos.z + _right.z * 0.48 + _fwd.z * 0.72
      );
      velocity = _aimTarget
        .clone()
        .sub(origin)
        .normalize()
        .addScaledVector(_right, spreadOffset)
        .normalize()
        .multiplyScalar(volleySpell.speed);
    } else {
      origin = new THREE.Vector3(
        this.playerPos.x + _fwd.x * 0.9 + _right.x * ((shotIndex - 1) * 0.22),
        this.playerPos.y + this.playerHeight - 0.16 + _fwd.y * 0.6,
        this.playerPos.z + _fwd.z * 0.9 + _right.z * ((shotIndex - 1) * 0.22)
      );
      velocity = _fwd
        .clone()
        .addScaledVector(_right, spreadOffset)
        .normalize()
        .multiplyScalar(volleySpell.speed);
    }

    const projId = `sv_${Date.now()}_${shotIndex}_${Math.random().toString(36).slice(2, 5)}`;
    this.spawnProjectile(
      'player',
      this.selfLanId ?? 'self',
      this.selfTeam,
      volleySpell,
      origin,
      velocity,
      0.1,
      false,
      projId
    );
    if (shotIndex > 0) {
      sanctumAudio.playCast(this.volleyRune, 0.1);
    }
    if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'spell:cast',
          spellId: projId,
          origin: [origin.x, origin.y, origin.z],
          velocity: [velocity.x, velocity.y, velocity.z],
          recipe,
          charge: 0.1,
        })
      );
    }
  }

  private firePlayerSpell(): void {
    const spell = this.computedSpells[this.activeSlot];
    if (this.slotCooldowns[this.activeSlot] > 0) return;
    if (this.playerMana < spell.manaCost) {
      this.pushFeed('Not enough Mana — shatter an Obelisk or Parry!', '#38bdf8');
      return;
    }

    const chargeRatio = Math.min(1, this.chargeTime / 0.85);
    this.playerMana = Math.max(0, this.playerMana - spell.manaCost);
    this.slotCooldowns[this.activeSlot] = spell.cooldown;
    this.recoilKick = 0.2 + chargeRatio * 0.14;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14 + chargeRatio * 0.12);
    this.selfShotsFired += 1;
    triggerHaptic('cast', this.hapticsEnabled);

    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    _fwd.set(0, 0, -1).applyEuler(_euler).normalize();
    _right.set(1, 0, 0).applyEuler(_euler).normalize();

    // Special Terra+Terra: Conjure a Destructible Runic Stone Bastion
    if (spell.spawnsBastion) {
      const dist = 4.6;
      const bx = this.playerPos.x + _fwd.x * dist;
      const bz = this.playerPos.z + _fwd.z * dist;
      if (Math.hypot(bx, bz) < ARENA_RADIUS - 2.2) {
        const bp: DestructibleBlueprint = {
          id: `bastion-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          kind: 'bastion',
          x: bx,
          y: groundHeightAt(bx, bz, this.arenaId),
          z: bz,
          width: 3.4,
          height: 2.3,
          depth: 0.9,
          rotY: this.playerYaw,
          maxHp: 110,
          hp: 110,
          destroyed: false,
        };
        this.spawnSingleDestructible(bp);
        this.pushFeed('Conjured Runic Bastion!', '#eab308');
        if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'block:spawn', block: bp }));
        }
      }
    }

    // Delivery Form: Arcane Nova (instant 360° shockwave around caster!)
    if (spell.isNova) {
      const radius = spell.blastRadius * (1 + chargeRatio * 0.2);
      const origin = this.playerPos.clone();
      this.spawnNovaRing(origin, radius, spell.primaryHex, spell.secondaryHex);
      this.spawnBurst(origin.x, origin.y + 1.0, origin.z, spell.primaryHex, 26, 8.5);
      sanctumAudio.playCast(spell.recipe.runeA, chargeRatio);
      sanctumAudio.playImpact(true, false);

      const dmgBoost = (1 + chargeRatio * 0.35) * (this.buffs.overdrive > 0 ? 1.35 : 1);
      this.applyBlastToBlocks(origin, radius, spell.structureDamage * dmgBoost, spell, true);
      const hitAny = this.applyBlastToRemoteWizards(origin, radius, spell.damage * dmgBoost, spell);
      if (hitAny) {
        this.selfShotsHit += 1;
      }

      if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'spell:nova',
            origin: [origin.x, origin.y, origin.z],
            radius,
            primaryHex: spell.primaryHex,
            secondaryHex: spell.secondaryHex,
          })
        );
      }
      this.emitHud();
      return;
    }

    const speed = spell.speed * (1 + chargeRatio * 0.22);
    let origin: THREE.Vector3;
    let velocity: THREE.Vector3;

    if (this.camThirdBlend > 0.35) {
      this.computeAimTargetPoint(_aimTarget);
      origin = new THREE.Vector3(
        this.playerPos.x + _right.x * 0.48 + _fwd.x * 0.72,
        this.playerPos.y + 1.46,
        this.playerPos.z + _right.z * 0.48 + _fwd.z * 0.72
      );
      velocity = _aimTarget.clone().sub(origin).normalize().multiplyScalar(speed);
    } else {
      origin = new THREE.Vector3(
        this.playerPos.x + _fwd.x * 0.85,
        this.playerPos.y + this.playerHeight - 0.18 + _fwd.y * 0.65,
        this.playerPos.z + _fwd.z * 0.85
      );
      velocity = _fwd.clone().multiplyScalar(speed);
    }
    if (spell.recipe.shape === 'mortar') {
      velocity.y += 5.8;
    }

    const projId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.spawnProjectile(
      'player',
      this.selfLanId ?? 'self',
      this.selfTeam,
      spell,
      origin,
      velocity,
      chargeRatio,
      false,
      projId
    );
    sanctumAudio.playCast(spell.recipe.runeA, chargeRatio);

    if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'spell:cast',
          spellId: projId,
          origin: [origin.x, origin.y, origin.z],
          velocity: [velocity.x, velocity.y, velocity.z],
          recipe: spell.recipe,
          charge: chargeRatio,
        })
      );
    }
    this.emitHud();
  }

  private spawnProjectile(
    owner: 'player' | 'remote',
    ownerId: string,
    ownerTeam: 0 | 1,
    spell: ComputedSpell,
    origin: THREE.Vector3,
    velocity: THREE.Vector3,
    charge: number,
    reflected = false,
    forcedId?: string
  ): void {
    const group = new THREE.Group();
    group.position.copy(origin);

    const coreScale = (1 + charge * 0.45) * (reflected ? 1.2 : 1);
    const coreGeo = spell.isBeamLike
      ? new THREE.OctahedronGeometry(spell.projectileRadius * 1.15, 0)
      : new THREE.IcosahedronGeometry(spell.projectileRadius, 1);

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: reflected ? 0xfef08a : spell.primaryHex,
      emissiveIntensity: 3.0,
      roughness: 0.1,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    if (spell.isBeamLike) {
      core.scale.set(0.65, 0.65, 2.5);
    }
    group.add(core);

    const ringGeo = new THREE.TorusGeometry(spell.projectileRadius * 1.35, 0.045, 6, 16);
    const ringMat = new THREE.MeshBasicMaterial({
      color: reflected ? 0x38bdf8 : spell.secondaryHex,
      transparent: true,
      opacity: 0.85,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    group.scale.setScalar(coreScale);
    this.scene.add(group);

    this.projectiles.push({
      id: forcedId ?? `pr_${Math.random().toString(36).slice(2, 8)}`,
      owner,
      ownerId,
      ownerTeam,
      spell,
      pos: origin.clone(),
      vel: velocity.clone(),
      charge,
      age: 0,
      maxAge: 4.5,
      mesh: group,
      reflected,
      didHitWizard: false,
    });
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      disposeObject3D(p.mesh);
    }
    this.projectiles = [];
  }

  private applyBlastToBlocks(
    hitPos: THREE.Vector3,
    blastRadius: number,
    structDmg: number,
    spell: ComputedSpell,
    fromPlayer: boolean
  ): boolean {
    let shatteredAny = false;
    for (const vis of Array.from(this.destructibles.values())) {
      const bp = vis.blueprint;
      if (bp.destroyed) continue;
      const cx = bp.x;
      const cy = bp.y + bp.height * 0.5;
      const cz = bp.z;
      const halfDiag = Math.hypot(bp.width * 0.5, bp.height * 0.5, bp.depth * 0.5);
      const dist = Math.hypot(hitPos.x - cx, hitPos.y - cy, hitPos.z - cz) - halfDiag * 0.65;
      if (dist <= blastRadius) {
        const falloff = THREE.MathUtils.clamp(
          1 - Math.max(0, dist) / (blastRadius + 0.5),
          0.35,
          1
        );
        const applied = structDmg * falloff;

        if (this.mode === 'lan') {
          if (fromPlayer && this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(
              JSON.stringify({
                type: 'block:damage',
                blockId: bp.id,
                damage: applied,
                impactPoint: [hitPos.x, hitPos.y, hitPos.z],
                rune: spell.recipe.runeA,
              })
            );
          }
        } else {
          bp.hp = Math.max(0, bp.hp - applied);
          vis.hitFlash = 0.2;
          if (bp.hp <= 0) {
            bp.destroyed = true;
            shatteredAny = true;
            if (fromPlayer) {
              this.selfBlocksDestroyed += 1;
            } else {
              const ai = this.remoteWizards.get(this.soloAiId);
              if (ai) ai.blocksDestroyed += 1;
            }
            this.shatterDestructibleVisual(vis, spell.recipe.runeA);
            if (bp.kind === 'obelisk' && fromPlayer) {
              this.playerMana = Math.min(this.playerMaxMana, this.playerMana + 40);
              this.pushFeed('Mana Obelisk shattered (+40 Mana)!', '#38bdf8');
            }
          } else {
            this.updateBlockDamageVisual(vis);
          }
        }
      }
    }
    return shatteredAny;
  }

  private applyBlastToRemoteWizards(
    hitPos: THREE.Vector3,
    blastRadius: number,
    directWizardDmg: number,
    spell: ComputedSpell
  ): boolean {
    let hitAny = false;
    for (const target of this.remoteWizards.values()) {
      if (!target.alive || target.hp <= 0) continue;
      // Friendly fire off in 2v2 Teams mode
      if (this.mode === 'lan' && this.lanMode === 'teams' && target.team === this.selfTeam) {
        continue;
      }

      const rDist = Math.hypot(
        hitPos.x - target.pos.x,
        hitPos.y - (target.pos.y + 1.05),
        hitPos.z - target.pos.z
      );
      if (rDist > blastRadius + 0.65) continue;

      hitAny = true;
      const falloff =
        rDist < 1.15
          ? 1.0
          : THREE.MathUtils.clamp(1 - rDist / (blastRadius + 0.85), 0.25, 0.9);
      let dmg = directWizardDmg * falloff;
      if (target.warding) {
        dmg *= 0.3;
        if (this.mode === 'solo') {
          target.parries += 1;
        }
        this.spawnBurst(target.pos.x, target.pos.y + 1.1, target.pos.z, 0x38bdf8, 12, 5);
      }

      // Umbra gravity vortex pulls enemy toward blast center; standard spells push outward
      const isPull = spell.pullForce > spell.knockback;
      const forceMag = isPull ? spell.pullForce : spell.knockback;
      const dx = isPull ? hitPos.x - target.pos.x : target.pos.x - hitPos.x;
      const dz = isPull ? hitPos.z - target.pos.z : target.pos.z - hitPos.z;
      const kbDir = _v1.set(dx, 0.28, dz);
      if (kbDir.lengthSq() > 0.0001) kbDir.normalize();
      else kbDir.set(0, 0.35, 1);

      const lifeStealHeal = spell.lifeSteal > 0 ? Math.round(spell.lifeSteal * falloff) : 0;

      if (this.mode === 'lan') {
        if (this.ws?.readyState === WebSocket.OPEN) {
          this.ws.send(
            JSON.stringify({
              type: 'player:hit',
              targetId: target.id,
              damage: dmg,
              spellName: spell.name,
              lifeSteal: lifeStealHeal,
              knockback: [
                kbDir.x * forceMag * 0.45,
                isPull ? 2.2 : 3.2,
                kbDir.z * forceMag * 0.45,
              ],
            })
          );
        }
      } else {
        let remaining = dmg;
        if (target.shield > 0) {
          const absorbed = Math.min(target.shield, remaining);
          target.shield -= absorbed;
          remaining -= absorbed;
        }
        target.hp = Math.max(0, target.hp - remaining);
        this.selfDamageDealt += dmg;
        target.hitFlash = 0.24;
        this.hitMarkerTimer = 0.24;
        if (spell.slowDuration > 0) {
          target.slowTimer = Math.max(target.slowTimer, spell.slowDuration);
        }
        target.vel.x += kbDir.x * forceMag * 0.5;
        target.vel.z += kbDir.z * forceMag * 0.5;
        if (lifeStealHeal > 0) {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + lifeStealHeal);
          this.spawnBurst(
            this.playerPos.x,
            this.playerPos.y + 1.1,
            this.playerPos.z,
            0xec4899,
            8,
            3.5
          );
        }
        sanctumAudio.playHitConfirm(false);
        triggerHaptic('hit', this.hapticsEnabled);
        if (dmg >= 22) this.hitstopTimer = 0.045;
        if (target.hp <= 0) {
          target.alive = false;
          this.selfKills += 1;
          this.pushFeed(`Banished ${target.name} with ${spell.name}!`, spell.primaryColor);
          this.spawnBurst(target.pos.x, target.pos.y + 1.1, target.pos.z, 0xf59e0b, 32, 9);
          this.finishSoloRound('player');
        }
      }
    }
    return hitAny;
  }

  private applyLocalPlayerDamage(
    rawDmg: number,
    sourceName: string,
    impactPos: THREE.Vector3,
    knockbackMag: number,
    isPull = false
  ): void {
    let remaining = rawDmg;
    if (this.playerShield > 0) {
      const absorbed = Math.min(this.playerShield, remaining);
      this.playerShield -= absorbed;
      remaining -= absorbed;
    }
    this.playerHp = Math.max(0, this.playerHp - remaining);
    this.playerHitFlash = 0.25;
    this.damageFlash = Math.min(1, this.damageFlash + 0.65);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
    sanctumAudio.playHitConfirm(true);
    triggerHaptic('damage', this.hapticsEnabled);

    const dx = isPull ? impactPos.x - this.playerPos.x : this.playerPos.x - impactPos.x;
    const dz = isPull ? impactPos.z - this.playerPos.z : this.playerPos.z - impactPos.z;
    const kbDir = _v1.set(dx, 0.25, dz);
    if (kbDir.lengthSq() > 0.0001) kbDir.normalize();
    this.playerVel.x += kbDir.x * knockbackMag * 0.5;
    this.playerVel.y += isPull ? 2.0 : 3.0;
    this.playerVel.z += kbDir.z * knockbackMag * 0.5;

    if (this.playerHp <= 0) {
      this.selfAlive = false;
      this.resetMovementAndInputState();
      const ai = this.remoteWizards.get(this.soloAiId);
      if (ai && this.mode === 'solo') {
        ai.kills += 1;
      }
      this.pushFeed(`Defeated by ${sourceName}`, '#f43f5e');
      this.finishSoloRound('rival');
    }
  }

  private detonateProjectile(proj: ActiveProjectile, hitPos: THREE.Vector3): void {
    const spell = proj.spell;
    const chargeBoost = 1 + proj.charge * 0.35;
    const reflectBoost = proj.reflected ? 1.35 : 1;
    const overdriveBoost = proj.owner === 'player' && this.buffs.overdrive > 0 ? 1.35 : 1;
    const blastRadius = spell.blastRadius * (1 + proj.charge * 0.25);

    this.spawnBurst(hitPos.x, hitPos.y, hitPos.z, spell.primaryHex, 20, 7.5);
    this.spawnBurst(hitPos.x, hitPos.y, hitPos.z, spell.secondaryHex, 10, 5.0);
    this.spawnFlash(hitPos.x, hitPos.y + 0.3, hitPos.z, spell.primaryHex, 8.5, 0.24);

    const structDmg = spell.structureDamage * (1 + proj.charge * 0.5) * reflectBoost;
    const shatteredAny = this.applyBlastToBlocks(
      hitPos,
      blastRadius,
      structDmg,
      spell,
      proj.owner === 'player'
    );

    const directWizardDmg = spell.damage * chargeBoost * reflectBoost * overdriveBoost;
    if (proj.owner === 'player') {
      const hitWizard = this.applyBlastToRemoteWizards(hitPos, blastRadius, directWizardDmg, spell);
      if (hitWizard && !proj.didHitWizard) {
        proj.didHitWizard = true;
        this.selfShotsHit += 1;
      }
    } else if (
      this.mode === 'solo' &&
      this.selfAlive &&
      this.playerHp > 0 &&
      this.blinkIframes <= 0
    ) {
      const pDist = Math.hypot(
        hitPos.x - this.playerPos.x,
        hitPos.y - (this.playerPos.y + 1.0),
        hitPos.z - this.playerPos.z
      );
      if (pDist <= blastRadius + 0.5) {
        const falloff =
          pDist < 1.15
            ? 1.0
            : THREE.MathUtils.clamp(1 - pDist / (blastRadius + 0.8), 0.25, 0.85);
        let dmg = directWizardDmg * falloff;
        if (this.aiOverdriveTimer > 0) dmg *= 1.25;
        if (this.wardTimer > 0) {
          dmg *= 0.28;
          this.pushFeed('Arcane Ward mitigated blast!', '#38bdf8');
        }
        const ai = this.remoteWizards.get(this.soloAiId);
        if (ai) {
          if (!proj.didHitWizard) {
            proj.didHitWizard = true;
            ai.shotsHit += 1;
          }
          ai.damageDealt += dmg;
        }
        if (spell.slowDuration > 0) {
          this.playerSlowTimer = Math.max(this.playerSlowTimer, spell.slowDuration);
        }
        if (spell.burnDamage > 0) this.playerBurnTimer = 2.5;
        const isPull = spell.pullForce > spell.knockback;
        this.applyLocalPlayerDamage(
          dmg,
          `Archmage Valen's ${spell.name}`,
          hitPos,
          isPull ? spell.pullForce : spell.knockback,
          isPull
        );
      }
    }

    sanctumAudio.playImpact(blastRadius > 3, shatteredAny);
    if (shatteredAny) triggerHaptic('quake', this.hapticsEnabled);
    const camDist = this.playerPos.distanceTo(hitPos);
    if (camDist < 18) {
      this.shakeTrauma = Math.min(
        1,
        this.shakeTrauma + (shatteredAny ? 0.42 : 0.18) * (1 - camDist / 20)
      );
    }
  }

  private updateBlockDamageVisual(vis: DestructibleVisual): void {
    const ratio = 1 - vis.blueprint.hp / vis.blueprint.maxHp;
    if (vis.blueprint.kind !== 'obelisk') {
      vis.mainMaterial.emissiveIntensity = ratio > 0.12 ? ratio * 2.2 : 0;
    } else {
      vis.mainMaterial.emissiveIntensity = 0.75 + ratio * 1.8;
    }
  }

  private shatterDestructibleVisual(vis: DestructibleVisual, rune: RuneType): void {
    const bp = vis.blueprint;
    this.scene.remove(vis.group);
    disposeObject3D(vis.group);
    this.destructibles.delete(bp.id);
    this.blocksDestroyed += 1;

    const theme = ARENA_THEMES[this.arenaId];
    const chunkColor =
      bp.kind === 'obelisk'
        ? theme.obeliskTint
        : bp.kind === 'bastion'
        ? theme.bastionTint
        : theme.stoneTint;
    this.spawnDebrisExplosion(
      bp.x,
      bp.y + bp.height * 0.5,
      bp.z,
      chunkColor,
      bp.kind === 'obelisk' ? 18 : 14
    );
    this.spawnBurst(
      bp.x,
      bp.y + bp.height * 0.5,
      bp.z,
      bp.kind === 'obelisk' ? theme.obeliskTint : RUNE_META[rune].hex,
      18,
      7.2
    );

    if (bp.kind === 'obelisk') {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
    }

    for (const other of this.destructibles.values()) {
      const ob = other.blueprint;
      if (
        !ob.destroyed &&
        Math.hypot(ob.x - bp.x, ob.z - bp.z) < 0.4 &&
        ob.y > bp.y + 0.1
      ) {
        ob.y = Math.max(groundHeightAt(ob.x, ob.z, this.arenaId), ob.y - bp.height);
        other.baseY = ob.y;
      }
    }
    this.emitHud();
  }

  // ==================== POOLED EFFECTS ====================

  private spawnDebrisExplosion(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number
  ): void {
    const scaledCount = Math.max(3, Math.round(count * this.particleScale));
    let spawned = 0;
    for (let i = 0; i < this.debrisCount && spawned < scaledCount; i++) {
      const d = this.debrisPool[i];
      if (!d.active) {
        d.active = true;
        d.pos.set(
          x + (Math.random() - 0.5) * 1.2,
          y + (Math.random() - 0.5) * 1.1,
          z + (Math.random() - 0.5) * 1.2
        );
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.8 + Math.random() * 6.5;
        d.vel.set(
          Math.cos(angle) * speed,
          3.2 + Math.random() * 5.8,
          Math.sin(angle) * speed
        );
        d.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        d.rotVel.set(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11
        );
        d.scale = 0.55 + Math.random() * 0.95;
        d.maxLife = 2.2 + Math.random() * 1.4;
        d.life = d.maxLife;
        d.color.setHex(colorHex).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
        this.debrisMesh.setColorAt(i, d.color);
        spawned++;
      }
    }
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number
  ): void {
    const scaledCount = Math.max(1, Math.round(count * this.particleScale));
    let spawned = 0;
    for (let i = 0; i < this.particleCount && spawned < scaledCount; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(x, y, z);
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = speed * (0.35 + Math.random() * 0.75);
        p.vel.set(
          Math.sin(phi) * Math.cos(theta) * spd,
          Math.cos(phi) * spd + 1.2,
          Math.sin(phi) * Math.sin(theta) * spd
        );
        p.scale = 0.7 + Math.random() * 1.1;
        p.maxLife = 0.3 + Math.random() * 0.42;
        p.life = p.maxLife;
        p.color.setHex(colorHex);
        this.particleMesh.setColorAt(i, p.color);
        spawned++;
      }
    }
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private spawnFlash(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    intensity: number,
    duration: number
  ): void {
    let chosen = this.flashes[0];
    for (const f of this.flashes) {
      if (f.life <= 0) {
        chosen = f;
        break;
      }
      if (f.life < chosen.life) chosen = f;
    }
    chosen.light.color.setHex(colorHex);
    chosen.light.position.set(x, y, z);
    chosen.light.intensity = intensity;
    chosen.peakIntensity = intensity;
    chosen.maxLife = duration;
    chosen.life = duration;
  }

  private pushFeed(text: string, accent: string): void {
    this.feed = [
      ...this.feed.slice(-3),
      { id: this.feedCounter++, text, accent, timestamp: performance.now() },
    ];
  }

  // ==================== COLLISION HELPERS ====================

  private resolveArenaAndBlockCollisions(pos: THREE.Vector3, radius: number): void {
    const maxR = ARENA_RADIUS - 1.3;
    const dist = Math.hypot(pos.x, pos.z);
    if (dist > maxR) {
      const k = maxR / dist;
      pos.x *= k;
      pos.z *= k;
    }

    for (const vis of this.destructibles.values()) {
      const bp = vis.blueprint;
      if (bp.destroyed) continue;
      if (pos.y >= bp.y + bp.height - 0.15 || pos.y + this.playerHeight <= bp.y + 0.05) {
        continue;
      }

      const dx = pos.x - bp.x;
      const dz = pos.z - bp.z;
      const cos = Math.cos(-bp.rotY);
      const sin = Math.sin(-bp.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      const hx = bp.width * 0.5 + radius;
      const hz = bp.depth * 0.5 + radius;

      if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
        const penX = hx - Math.abs(lx);
        const penZ = hz - Math.abs(lz);
        let nlx = lx;
        let nlz = lz;
        if (penX < penZ) {
          nlx = lx >= 0 ? hx : -hx;
        } else {
          nlz = lz >= 0 ? hz : -hz;
        }
        const cosB = Math.cos(bp.rotY);
        const sinB = Math.sin(bp.rotY);
        pos.x = bp.x + nlx * cosB - nlz * sinB;
        pos.z = bp.z + nlx * sinB + nlz * cosB;
      }
    }
  }

  private checkPointInDestructible(point: THREE.Vector3, pad: number): DestructibleVisual | null {
    for (const vis of this.destructibles.values()) {
      const bp = vis.blueprint;
      if (bp.destroyed) continue;
      if (point.y < bp.y - pad || point.y > bp.y + bp.height + pad) continue;
      const dx = point.x - bp.x;
      const dz = point.z - bp.z;
      const cos = Math.cos(-bp.rotY);
      const sin = Math.sin(-bp.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= bp.width * 0.5 + pad && Math.abs(lz) <= bp.depth * 0.5 + pad) {
        return vis;
      }
    }
    return null;
  }

  private getMoveDirection(out: THREE.Vector3): void {
    if (this.phase !== 'playing' || !this.selfAlive || this.isLoadingArena) {
      out.set(0, 0, 0);
      return;
    }
    let moveF = 0;
    let moveR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    moveR += this.touchMoveX;
    moveF -= this.touchMoveY;

    _fwd.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    _right.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
    out.set(0, 0, 0).addScaledVector(_fwd, moveF).addScaledVector(_right, moveR);
    if (out.lengthSq() > 1) out.normalize();
  }

  // ==================== MAIN SIMULATION TICK ====================

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.isBooted && !this.isLoadingArena) {
      this.elapsed += dt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepWorld(dt);
      }
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private stepWorld(dt: number): void {
    for (let i = 0; i < this.braziers.length; i++) {
      const b = this.braziers[i];
      b.rotation.y += dt * 1.4;
      b.position.y = 2.45 + Math.sin(this.elapsed * 3.5 + i) * 0.08;
    }
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i];
      f.position.y += Math.sin(this.elapsed * 0.6 + i * 1.4) * dt * 0.25;
    }
    for (const vis of this.destructibles.values()) {
      if (vis.crystalRing) {
        vis.crystalRing.rotation.y += dt * 1.3;
        vis.crystalRing.rotation.x = Math.sin(this.elapsed * 1.8) * 0.35;
      }
      if (Math.abs(vis.group.position.y - vis.baseY) > 0.005) {
        vis.group.position.y = THREE.MathUtils.damp(vis.group.position.y, vis.baseY, 10, dt);
      }
      if (vis.hitFlash > 0) {
        vis.hitFlash = Math.max(0, vis.hitFlash - dt);
        vis.group.scale.setScalar(1 + vis.hitFlash * 0.18);
      } else {
        vis.group.scale.setScalar(1);
      }
    }

    if (this.phase === 'title') {
      const camAngle = this.elapsed * 0.14;
      this.camera.position.set(
        Math.cos(camAngle) * 23.5,
        10.5 + Math.sin(this.elapsed * 0.35) * 1.4,
        Math.sin(camAngle) * 23.5
      );
      this.camera.lookAt(0, 2.2, 0);
      this.animateRemoteWizards(dt);
      this.stepPools(dt);
      return;
    }

    if (this.phase === 'round_over' && this.mode === 'solo') {
      this.roundResetCountdown -= dt;
      if (this.roundResetCountdown <= 0) {
        this.roundNumber += 1;
        this.resetRoundEntities(0);
        this.phase = 'playing';
        this.pushFeed(`Round ${this.roundNumber} — Archmage grows fiercer!`, '#f59e0b');
        this.emitHud();
      }
    }

    if (this.phase === 'playing') {
      this.stepPlayer(dt);
      if (this.mode === 'solo') {
        this.stepSoloAi(dt);
        this.stepSoloArenaDirector(dt);
      } else {
        this.stepLanNetworking(dt);
      }
      this.stepProjectiles(dt);
      this.stepPowerupsAndEvents(dt);
    }

    this.animateRemoteWizards(dt);
    this.animateFirstPersonHands(dt);
    this.stepPools(dt);

    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.parryBannerTimer = Math.max(0, this.parryBannerTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 12, dt);
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 8, dt);

    const targetFov =
      76 +
      this.fovKick +
      (this.buffs.zephyr > 0 ? 4.5 : 0) -
      (this.isCharging ? 4.5 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepPlayer(dt: number): void {
    // Spectator Orbit Camera when eliminated mid-round in 3P/4P LAN
    if (this.mode === 'lan' && !this.selfAlive) {
      if (this.fpHands) this.fpHands.root.visible = false;
      const orbitAng = this.elapsed * 0.28;
      this.camera.position.set(
        Math.cos(orbitAng) * 22,
        12.5 + Math.sin(this.elapsed * 0.5) * 1.2,
        Math.sin(orbitAng) * 22
      );
      this.camera.lookAt(0, 2.0, 0);
      return;
    }

    if (this.mode === 'solo') {
      this.roundTimer = Math.max(0, this.roundTimer - dt);
      if (this.roundTimer <= 0) {
        const ai = this.remoteWizards.get(this.soloAiId);
        const aiHp = ai ? ai.hp : 0;
        const winner =
          this.playerHp > aiHp ? 'player' : aiHp > this.playerHp ? 'rival' : 'draw';
        this.finishSoloRound(winner);
        return;
      }
    }

    const overchargeActive = this.activeEvent?.kind === 'mana_overcharge';
    const cooldownRate =
      (this.buffs.aether > 0 ? 1.55 : 1) * (overchargeActive ? 1.35 : 1);

    for (let i = 0; i < 3; i++) {
      this.slotCooldowns[i] = Math.max(0, this.slotCooldowns[i] - dt * cooldownRate);
    }
    this.wardCooldown = Math.max(0, this.wardCooldown - dt * cooldownRate);
    this.blinkCooldown = Math.max(0, this.blinkCooldown - dt * cooldownRate);
    this.skill1Cooldown = Math.max(0, this.skill1Cooldown - dt * cooldownRate);
    this.skill2Cooldown = Math.max(0, this.skill2Cooldown - dt * cooldownRate);
    this.blinkIframes = Math.max(0, this.blinkIframes - dt);
    this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
    this.playerHitFlash = Math.max(0, this.playerHitFlash - dt);

    // Fire staggered Starfall Volley bolts (3 rapid bolts)
    if (this.pendingVolleyShots > 0) {
      this.volleyShotTimer -= dt;
      if (this.volleyShotTimer <= 0) {
        const shotIdx = 3 - this.pendingVolleyShots;
        this.pendingVolleyShots -= 1;
        this.volleyShotTimer = 0.085;
        this.fireVolleyBolt(shotIdx);
      }
    }

    if (this.wardTimer > 0) {
      this.wardTimer = Math.max(0, this.wardTimer - dt);
      this.wardElapsed += dt;
    }

    if (this.isCharging) {
      this.chargeTime = Math.min(1.0, this.chargeTime + dt);
    }

    if (this.playerBurnTimer > 0 && this.mode === 'solo') {
      this.playerBurnTimer -= dt;
      this.playerBurnTick += dt;
      if (this.playerBurnTick >= 0.6) {
        this.playerBurnTick = 0;
        this.playerHp = Math.max(1, this.playerHp - 2);
      }
    }

    const manaMult =
      (this.buffs.aether > 0 ? 2.5 : 1) * (overchargeActive ? 2.2 : 1);
    const manaRegen = (this.isCharging ? 5 : 15) * manaMult;
    this.playerMana = Math.min(this.playerMaxMana, this.playerMana + manaRegen * dt);

    // Horizontal Movement (Zephyr relic gives +35% haste)
    const speedBase =
      (this.playerSlowTimer > 0 ? 5.2 : 8.6) * (this.buffs.zephyr > 0 ? 1.35 : 1);
    const speed = this.isCharging ? speedBase * 0.78 : speedBase;
    this.getMoveDirection(_v1);

    const accel = this.onGround ? 14 : 6;
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _v1.x * speed, accel, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _v1.z * speed, accel, dt);

    if (this.onGround) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const lowGrav = this.activeEvent?.kind === 'low_gravity';
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      const baseJump = lowGrav ? 10.2 : 8.4;
      this.playerVel.y = baseJump * (this.buffs.zephyr > 0 ? 1.22 : 1);
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    this.playerVel.y -= (lowGrav ? 10.5 : 22.0) * dt;

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    this.resolveArenaAndBlockCollisions(this.playerPos, this.playerRadius);

    let floorY = groundHeightAt(this.playerPos.x, this.playerPos.z, this.arenaId);
    for (const vis of this.destructibles.values()) {
      const bp = vis.blueprint;
      if (bp.destroyed) continue;
      if (this.playerPos.y >= bp.y + bp.height - 0.35) {
        const dx = this.playerPos.x - bp.x;
        const dz = this.playerPos.z - bp.z;
        const cos = Math.cos(-bp.rotY);
        const sin = Math.sin(-bp.rotY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) < bp.width * 0.5 + 0.3 && Math.abs(lz) < bp.depth * 0.5 + 0.3) {
          floorY = Math.max(floorY, bp.y + bp.height);
        }
      }
    }

    if (this.playerPos.y <= floorY) {
      this.playerPos.y = floorY;
      this.playerVel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    if (this.lookSmoothing > 0.02) {
      const lambda = THREE.MathUtils.lerp(52, 14, this.lookSmoothing);
      this.playerYaw = THREE.MathUtils.damp(this.playerYaw, this.targetYaw, lambda, dt);
      this.playerPitch = THREE.MathUtils.damp(this.playerPitch, this.targetPitch, lambda, dt);
    } else {
      this.playerYaw = this.targetYaw;
      this.playerPitch = this.targetPitch;
    }

    // Smoothly blend 1st-person <-> 3rd-person over-the-shoulder camera
    const targetThird = this.cameraPerspective === 'third' ? 1 : 0;
    this.camThirdBlend = THREE.MathUtils.damp(this.camThirdBlend, targetThird, 12, dt);
    if (Math.abs(this.camThirdBlend - targetThird) < 0.002) {
      this.camThirdBlend = targetThird;
    }
    this.syncViewVisibility();

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const bob =
      this.onGround && this.camThirdBlend < 0.5
        ? Math.sin(this.elapsed * 10.5) * Math.min(1, horizSpeed / 8) * 0.055 * (1 - this.camThirdBlend)
        : 0;
    const shake = this.shakeTrauma * this.shakeTrauma;
    const sx = (Math.random() - 0.5) * shake * 0.28;
    const sy = (Math.random() - 0.5) * shake * 0.28;

    _euler.set(
      this.playerPitch + this.recoilKick * 0.32 + sy * 0.25,
      this.playerYaw + sx * 0.25,
      0,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(_euler);

    if (this.camThirdBlend <= 0.01) {
      this.camera.position.set(
        this.playerPos.x + sx,
        this.playerPos.y + this.playerHeight + bob + sy,
        this.playerPos.z
      );
    } else {
      // Over-the-shoulder 3rd-person pivot & collision sweep against blocks/floor
      _camPivot.set(this.playerPos.x, this.playerPos.y + 1.62, this.playerPos.z);
      _fwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();

      const backDist = 3.85 * this.camThirdBlend;
      const rightOffset = 0.78 * this.camThirdBlend;
      const upOffset = 0.42 * this.camThirdBlend;

      _camDesired
        .copy(_camPivot)
        .addScaledVector(_fwd, -backDist)
        .addScaledVector(_right, rightOffset)
        .addScaledVector(_up, upOffset);

      // Sweep along ray from pivot to desired camera pos so blocks never occlude view
      let safeT = 1.0;
      const samples = 10;
      for (let s = 1; s <= samples; s++) {
        const t = s / samples;
        _v3.lerpVectors(_camPivot, _camDesired, t);
        if (this.checkPointInDestructible(_v3, 0.28)) {
          safeT = Math.max(0.18, (s - 1) / samples);
          break;
        }
        const gY = groundHeightAt(_v3.x, _v3.z, this.arenaId) + 0.35;
        if (_v3.y < gY) {
          _camDesired.y = Math.max(_camDesired.y, gY);
        }
      }
      _v3.lerpVectors(_camPivot, _camDesired, safeT);
      const finalFloor = groundHeightAt(_v3.x, _v3.z, this.arenaId) + 0.35;
      if (_v3.y < finalFloor) _v3.y = finalFloor;
      this.camera.position.set(_v3.x + sx, _v3.y + sy, _v3.z);
    }

    // Animate local 3rd-person wizard body when visible
    if (this.localWizardRig && this.localWizardRig.root.visible) {
      this.localWizardRig.root.position.copy(this.playerPos);
      _animInput.yaw = this.playerYaw + Math.PI;
      _animInput.pitch = this.playerPitch;
      _animInput.vx = this.playerVel.x;
      _animInput.vy = this.playerVel.y;
      _animInput.vz = this.playerVel.z;
      _animInput.onGround = this.onGround;
      _animInput.charging = this.isCharging ? Math.min(1, this.chargeTime / 0.85) : 0;
      _animInput.castRecoil = Math.min(1, this.recoilKick * 3.2);
      _animInput.warding = this.wardTimer > 0;
      _animInput.hitFlash = this.playerHitFlash;
      _animInput.alive = this.selfAlive;
      _animInput.activeRuneHex = this.computedSpells[this.activeSlot].primaryHex;
      _animInput.seed = this.selfSlotIndex;
      animateWizardRig(this.localWizardRig, _animInput, this.elapsed, dt);
    }
  }

  private stepSoloAi(dt: number): void {
    const ai = this.remoteWizards.get(this.soloAiId);
    if (!ai || !ai.alive || ai.hp <= 0) return;

    ai.prevPos.copy(ai.pos);
    ai.slowTimer = Math.max(0, ai.slowTimer - dt);
    this.aiWardCooldown = Math.max(0, this.aiWardCooldown - dt);
    this.aiBlinkCooldown = Math.max(0, this.aiBlinkCooldown - dt);
    this.aiJumpCooldown = Math.max(0, this.aiJumpCooldown - dt);
    this.aiOverdriveTimer = Math.max(0, this.aiOverdriveTimer - dt);
    this.aiZephyrTimer = Math.max(0, this.aiZephyrTimer - dt);

    if (this.aiWardTimer > 0) {
      this.aiWardTimer = Math.max(0, this.aiWardTimer - dt);
      ai.warding = this.aiWardTimer > 0;
    } else {
      ai.warding = false;
    }

    // Prune stale projectile IDs so the set stays tiny
    if (this.aiEvaluatedProjectiles.size > 24) {
      const liveIds = new Set(this.projectiles.map((p) => p.id));
      for (const id of Array.from(this.aiEvaluatedProjectiles)) {
        if (!liveIds.has(id)) this.aiEvaluatedProjectiles.delete(id);
      }
    }

    const toPlayerX = this.playerPos.x - ai.pos.x;
    const toPlayerZ = this.playerPos.z - ai.pos.z;
    const dist = Math.hypot(toPlayerX, toPlayerZ);
    const dirX = toPlayerX / Math.max(0.001, dist);
    const dirZ = toPlayerZ / Math.max(0.001, dist);
    ai.targetYaw = Math.atan2(toPlayerX, toPlayerZ);

    // 1. Check Solo Power-Up Relic pickup by AI
    let nearestRelic: PowerUpVisual | null = null;
    let nearestRelicDist = 15.5;
    for (const vis of Array.from(this.powerups.values())) {
      const rd = Math.hypot(ai.pos.x - vis.group.position.x, ai.pos.z - vis.group.position.z);
      if (rd < 1.8) {
        this.removePowerupVisual(vis.id);
        if (vis.kind === 'aegis') {
          ai.shield = Math.min(40, ai.shield + 28);
          ai.hp = Math.min(ai.maxHp, ai.hp + 18);
        } else if (vis.kind === 'overdrive') {
          this.aiOverdriveTimer = 10;
        } else if (vis.kind === 'zephyr') {
          this.aiZephyrTimer = 10;
        }
        this.spawnBurst(ai.pos.x, ai.pos.y + 1.2, ai.pos.z, POWERUP_COLORS[vis.kind].primary, 14, 5);
        this.pushFeed(
          `${ai.name} claimed ${vis.kind.toUpperCase()}!`,
          POWERUP_COLORS[vis.kind].hex
        );
        this.emitHud();
        continue;
      }
      if (rd < nearestRelicDist) {
        nearestRelicDist = rd;
        nearestRelic = vis;
      }
    }

    // 2. Check incoming meteor danger
    let dangerMeteor: ActiveMeteor | null = null;
    for (const m of this.activeMeteors) {
      const md = Math.hypot(ai.pos.x - m.targetPos.x, ai.pos.z - m.targetPos.z);
      if (md < m.radius + 2.4) {
        dangerMeteor = m;
        break;
      }
    }

    // 3. Tactical 5-State Brain (no more mindless left-right strafing!)
    this.aiStateTimer -= dt;
    if (dangerMeteor) {
      this.aiState = 'dodge_meteor';
      this.aiStateTimer = 0.55;
    } else if (nearestRelic && ai.hp > 25 && (ai.hp < 75 || nearestRelicDist < 10.5)) {
      this.aiState = 'seek_relic';
    } else if (this.aiStateTimer <= 0 || this.aiState === 'dodge_meteor' || this.aiState === 'seek_relic') {
      this.aiHasCoverGoal = false;
      const roll = Math.random();
      if (ai.hp < 46 && roll < 0.52) {
        this.aiState = 'take_cover';
        this.aiStateTimer = 2.4 + Math.random() * 1.4;
      } else if (dist > 15 && roll < 0.55) {
        this.aiState = 'flank_push';
        this.aiStateTimer = 2.2 + Math.random() * 1.5;
        this.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
      } else {
        this.aiState = 'duel';
        this.aiStateTimer = 1.9 + Math.random() * 1.8;
        if (Math.random() < 0.65) this.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
      }
    }

    // Compute desired horizontal move vector based on active state
    let moveX = 0;
    let moveZ = 0;
    const strafeX = -dirZ * this.aiStrafeDir;
    const strafeZ = dirX * this.aiStrafeDir;

    if (this.aiState === 'dodge_meteor' && dangerMeteor) {
      const ex = ai.pos.x - dangerMeteor.targetPos.x;
      const ez = ai.pos.z - dangerMeteor.targetPos.z;
      const el = Math.max(0.01, Math.hypot(ex, ez));
      moveX = (ex / el) * 1.25;
      moveZ = (ez / el) * 1.25;
    } else if (this.aiState === 'seek_relic' && nearestRelic) {
      const rx = nearestRelic.group.position.x - ai.pos.x;
      const rz = nearestRelic.group.position.z - ai.pos.z;
      const rl = Math.max(0.01, Math.hypot(rx, rz));
      moveX = rx / rl;
      moveZ = rz / rl;
    } else if (this.aiState === 'take_cover') {
      if (!this.aiHasCoverGoal) {
        let bestScore = Infinity;
        for (const vis of this.destructibles.values()) {
          const bp = vis.blueprint;
          if (bp.destroyed) continue;
          const dAi = Math.hypot(bp.x - ai.pos.x, bp.z - ai.pos.z);
          if (dAi > 13 || dAi < 1.5) continue;
          // Prefer a spot on the far side of the pillar relative to the player
          const bx = bp.x - dirX * (bp.width * 0.5 + 1.5);
          const bz = bp.z - dirZ * (bp.depth * 0.5 + 1.5);
          if (Math.hypot(bx, bz) > ARENA_RADIUS - 2.4) continue;
          const score = dAi;
          if (score < bestScore) {
            bestScore = score;
            this.aiCoverGoal.set(bx, 0, bz);
            this.aiHasCoverGoal = true;
          }
        }
      }
      if (this.aiHasCoverGoal) {
        const cx = this.aiCoverGoal.x - ai.pos.x;
        const cz = this.aiCoverGoal.z - ai.pos.z;
        const cd = Math.hypot(cx, cz);
        if (cd > 1.1) {
          moveX = cx / cd;
          moveZ = cz / cd;
        } else {
          // Peek slightly around cover while winding up
          moveX = strafeX * 0.45;
          moveZ = strafeZ * 0.45;
        }
      } else {
        // Fallback: back away with diagonal retreat
        moveX = -dirX * 0.7 + strafeX * 0.55;
        moveZ = -dirZ * 0.7 + strafeZ * 0.55;
      }
    } else if (this.aiState === 'flank_push') {
      const closeFactor = dist > 11 ? 0.72 : 0.15;
      moveX = dirX * closeFactor + strafeX * 0.72;
      moveZ = dirZ * closeFactor + strafeZ * 0.72;
    } else {
      // Tactical duel: vary range naturally and pause briefly during casts
      const prefMin = 9.5;
      const prefMax = 17.5;
      let radial = 0;
      if (dist > prefMax) radial = 0.65;
      else if (dist < prefMin) radial = -0.58;
      const strafeWeight = this.aiWindupTimer > 0 ? 0.32 : 0.62;
      moveX = dirX * radial + strafeX * strafeWeight;
      moveZ = dirZ * radial + strafeZ * strafeWeight;
    }

    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 1) {
      moveX /= mLen;
      moveZ /= mLen;
    }

    // Subtle lateral dodge impulse if an enemy projectile is heading toward AI (instead of 100% shield spam)
    for (const p of this.projectiles) {
      if (p.owner !== 'player') continue;
      const pdx = ai.pos.x - p.pos.x;
      const pdz = ai.pos.z - p.pos.z;
      const pDist = Math.hypot(pdx, pdz);
      if (pDist < 11.5 && pDist > 1.8) {
        const dot = (p.vel.x * pdx + p.vel.z * pdz) / Math.max(0.01, p.vel.length() * pDist);
        if (dot > 0.84) {
          // 1. Fair single-roll Arcane Ward evaluation (at most ONCE per projectile ID!)
          if (
            !this.aiEvaluatedProjectiles.has(p.id) &&
            pDist < 6.8 &&
            this.aiWardCooldown <= 0 &&
            !ai.warding &&
            this.aiWindupTimer <= 0
          ) {
            this.aiEvaluatedProjectiles.add(p.id);
            const blockChance = Math.min(0.32, 0.16 + this.roundNumber * 0.04);
            if (Math.random() < blockChance) {
              this.aiWardTimer = 0.48;
              ai.warding = true;
              this.aiWardCooldown = 7.5 + Math.random() * 2.5;
              sanctumAudio.playWardRaise();
            }
          } else if (
            this.aiBlinkCooldown <= 0 &&
            pDist < 5.5 &&
            ai.hp < 70 &&
            Math.random() < 0.04
          ) {
            // Occasional evasive Blink dash perpendicular to shot
            this.aiBlinkCooldown = 8.0 + Math.random() * 2.5;
            const side = Math.random() > 0.5 ? 1 : -1;
            const bx = -p.vel.z;
            const bz = p.vel.x;
            const bl = Math.max(0.01, Math.hypot(bx, bz));
            this.spawnBurst(ai.pos.x, ai.pos.y + 1.0, ai.pos.z, 0xc084fc, 12, 4.5);
            for (let s = 0; s < 5; s++) {
              ai.pos.x += ((bx / bl) * side * 4.8) / 5;
              ai.pos.z += ((bz / bl) * side * 4.8) / 5;
              this.resolveArenaAndBlockCollisions(ai.pos, 0.65);
            }
            this.spawnBurst(ai.pos.x, ai.pos.y + 1.0, ai.pos.z, 0x38bdf8, 10, 4.0);
          } else {
            // Natural sidestep instead of rigid shield-block
            const pLen = Math.max(0.01, Math.hypot(p.vel.x, p.vel.z));
            const dodgeDir = this.aiStrafeDir;
            moveX = THREE.MathUtils.lerp(moveX, (-p.vel.z / pLen) * dodgeDir, 0.48);
            moveZ = THREE.MathUtils.lerp(moveZ, (p.vel.x / pLen) * dodgeDir, 0.48);
          }
          break;
        }
      }
    }

    const baseAiSpeed =
      (ai.slowTimer > 0 ? 3.5 : 5.7 + Math.min(1.5, (this.roundNumber - 1) * 0.35)) *
      (this.aiZephyrTimer > 0 ? 1.28 : 1);

    ai.vel.x = THREE.MathUtils.damp(ai.vel.x, moveX * baseAiSpeed, 7.5, dt);
    ai.vel.z = THREE.MathUtils.damp(ai.vel.z, moveZ * baseAiSpeed, 7.5, dt);

    // Occasional tactical jump over blasts / during flank pushes
    const lowGrav = this.activeEvent?.kind === 'low_gravity';
    if (ai.onGround && this.aiJumpCooldown <= 0 && (this.aiState === 'flank_push' || dangerMeteor)) {
      if (Math.random() < 0.025 || dangerMeteor) {
        ai.vel.y = lowGrav ? 9.5 : 7.8;
        ai.onGround = false;
        this.aiJumpCooldown = 3.2 + Math.random() * 2.4;
      }
    }
    ai.vel.y -= (lowGrav ? 10.5 : 22.0) * dt;

    ai.pos.x += ai.vel.x * dt;
    ai.pos.z += ai.vel.z * dt;
    ai.pos.y += ai.vel.y * dt;
    this.resolveArenaAndBlockCollisions(ai.pos, 0.65);

    const floorY = groundHeightAt(ai.pos.x, ai.pos.z, this.arenaId);
    if (ai.pos.y <= floorY) {
      ai.pos.y = floorY;
      ai.vel.y = 0;
      ai.onGround = true;
    } else {
      ai.onGround = false;
    }
    ai.targetPos.copy(ai.pos);

    // 4. Spellcasting (with slight human-like aim variance & distance-appropriate spell selection)
    if (this.aiWindupTimer > 0 && this.aiPendingSpell) {
      this.aiWindupTimer -= dt;
      ai.charging = 1 - Math.max(0, this.aiWindupTimer / this.aiWindupDuration);
      if (this.aiWindupTimer <= 0) {
        const spell = this.aiPendingSpell;
        this.aiPendingSpell = null;
        ai.charging = 0;
        ai.castRecoil = 0.32;
        ai.shotsFired += 1;

        const origin = new THREE.Vector3(
          ai.pos.x + dirX * 0.85,
          ai.pos.y + 1.42,
          ai.pos.z + dirZ * 0.85
        );
        const travelEst = dist / Math.max(12, spell.speed);
        const leadFactor = 0.25 + Math.min(0.25, this.roundNumber * 0.06);
        const aimJitter = Math.max(0.18, 0.55 - this.roundNumber * 0.08);
        const aimX =
          this.playerPos.x +
          this.playerVel.x * travelEst * leadFactor +
          (Math.random() - 0.5) * aimJitter;
        const aimY = this.playerPos.y + 1.2 + (Math.random() - 0.5) * 0.22;
        const aimZ =
          this.playerPos.z +
          this.playerVel.z * travelEst * leadFactor +
          (Math.random() - 0.5) * aimJitter;
        const vel = new THREE.Vector3(aimX - origin.x, aimY - origin.y, aimZ - origin.z)
          .normalize()
          .multiplyScalar(spell.speed * 0.86);
        if (spell.recipe.shape === 'mortar') vel.y += 4.8;

        this.spawnProjectile('remote', ai.id, ai.team, spell, origin, vel, 0.25);
        sanctumAudio.playCast(spell.recipe.runeA, 0.3);
        this.aiCastCooldown = Math.max(
          1.15,
          2.25 - this.roundNumber * 0.16 + Math.random() * 0.75
        );
      }
    } else {
      ai.charging = 0;
      this.aiCastCooldown -= dt;
      if (this.aiCastCooldown <= 0 && !ai.warding) {
        // Choose spell contextually based on range
        const aiSpells: SpellRecipe[] =
          dist > 18
            ? [
                { id: 'ai_long1', runeA: 'glacies', runeB: 'fulgur', shape: 'lance', augment: 'swiftcast' },
                { id: 'ai_long2', runeA: 'ignis', runeB: 'terra', shape: 'mortar', augment: 'siege' },
              ]
            : [
                { id: 'ai1', runeA: 'ignis', runeB: 'ignis', shape: 'orb', augment: 'siege' },
                { id: 'ai2', runeA: 'glacies', runeB: 'fulgur', shape: 'lance', augment: 'swiftcast' },
                { id: 'ai3', runeA: 'ignis', runeB: 'terra', shape: 'mortar', augment: 'siege' },
                { id: 'ai4', runeA: 'umbra', runeB: 'fulgur', shape: 'orb', augment: 'overcharge' },
              ];
        const pick = aiSpells[Math.floor(Math.random() * aiSpells.length)];
        this.aiPendingSpell = computeSpell(pick);
        ai.activeRune = pick.runeA;
        this.aiWindupDuration = Math.max(0.46, 0.65 - this.roundNumber * 0.04);
        this.aiWindupTimer = this.aiWindupDuration;
      }
    }
  }

  private stepLanNetworking(dt: number): void {
    for (const w of this.remoteWizards.values()) {
      w.prevPos.copy(w.pos);
      w.pos.x = THREE.MathUtils.damp(w.pos.x, w.targetPos.x, 14, dt);
      w.pos.y = THREE.MathUtils.damp(w.pos.y, w.targetPos.y, 14, dt);
      w.pos.z = THREE.MathUtils.damp(w.pos.z, w.targetPos.z, 14, dt);
    }

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    this.lanSyncAccum += dt;
    if (this.lanSyncAccum >= 0.05) {
      this.lanSyncAccum = 0;
      this.ws.send(
        JSON.stringify({
          type: 'player:state',
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.playerYaw + Math.PI,
          pitch: this.playerPitch,
          warding: this.wardTimer > 0,
          charging: this.isCharging ? Math.min(1, this.chargeTime / 0.85) : 0,
          activeRune: this.computedSpells[this.activeSlot].recipe.runeA,
        })
      );
    }

    this.pingTimer += dt;
    if (this.pingTimer >= 2.5) {
      this.pingTimer = 0;
      this.ws.send(JSON.stringify({ type: 'ping', ts: performance.now() }));
    }
  }

  private stepProjectiles(dt: number): void {
    const lowGrav = this.activeEvent?.kind === 'low_gravity';
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        disposeObject3D(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.vel.y -= p.spell.gravity * (lowGrav ? 0.45 : 1) * dt;
      const stepDist = p.vel.length() * dt;
      const subSteps = Math.max(1, Math.ceil(stepDist / 0.45));
      const subDt = dt / subSteps;
      let collided = false;

      for (let s = 0; s < subSteps; s++) {
        p.pos.addScaledVector(p.vel, subDt);

        const isEnemyToSelf =
          p.owner === 'remote' &&
          !(this.mode === 'lan' && this.lanMode === 'teams' && p.ownerTeam === this.selfTeam);

        // 1. Perfect Parry / Arcane Ward Deflection (chest-centered so it works identically in 1st & 3rd person)
        if (isEnemyToSelf && this.selfAlive && this.wardTimer > 0) {
          _v1.set(this.playerPos.x, this.playerPos.y + 1.25, this.playerPos.z);
          const distToPlayer = p.pos.distanceTo(_v1);
          if (distToPlayer < 2.45 && this.wardElapsed <= this.wardPerfectWindow) {
            p.owner = 'player';
            p.ownerId = this.selfLanId ?? 'self';
            p.ownerTeam = this.selfTeam;
            p.reflected = true;
            p.didHitWizard = false;
            p.age = 0;
            _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
            _fwd.set(0, 0, -1).applyEuler(_euler).normalize();
            const newSpd = Math.max(36, p.vel.length() * 1.45);
            p.vel.copy(_fwd).multiplyScalar(newSpd);
            p.pos.copy(_v1).addScaledVector(_fwd, 1.45);

            this.parryCount += 1;
            this.parryBannerTimer = 1.15;
            this.hitstopTimer = 0.058;
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
            this.playerMana = Math.min(this.playerMaxMana, this.playerMana + 28);
            this.spawnBurst(p.pos.x, p.pos.y, p.pos.z, 0xfef08a, 24, 7.5);
            sanctumAudio.playPerfectParry();
            triggerHaptic('parry', this.hapticsEnabled);
            this.pushFeed('PERFECT PARRY! Spell deflected (+28 Mana)', '#facc15');

            if (this.mode === 'lan' && this.ws?.readyState === WebSocket.OPEN) {
              this.ws.send(
                JSON.stringify({
                  type: 'spell:parry',
                  origin: [p.pos.x, p.pos.y, p.pos.z],
                  velocity: [p.vel.x, p.vel.y, p.vel.z],
                  recipe: p.spell.recipe,
                })
              );
            }
            this.emitHud();
            break;
          }
        }

        // 2. Floor hit
        const gY = groundHeightAt(p.pos.x, p.pos.z, this.arenaId);
        if (p.pos.y <= gY + 0.12 && Math.hypot(p.pos.x, p.pos.z) <= ARENA_RADIUS + 2) {
          collided = true;
          break;
        }

        // 3. Destructible structure hit
        if (this.checkPointInDestructible(p.pos, p.spell.projectileRadius)) {
          collided = true;
          break;
        }

        // 4. Direct Remote Wizard hit
        if (p.owner === 'player') {
          for (const target of this.remoteWizards.values()) {
            if (!target.alive || target.hp <= 0) continue;
            if (this.mode === 'lan' && this.lanMode === 'teams' && target.team === this.selfTeam) {
              continue;
            }
            const d = Math.hypot(
              p.pos.x - target.pos.x,
              p.pos.y - (target.pos.y + 1.05),
              p.pos.z - target.pos.z
            );
            if (d < 0.92 + p.spell.projectileRadius) {
              collided = true;
              break;
            }
          }
          if (collided) break;
        }

        // 5. Direct Player hit
        if (isEnemyToSelf && this.selfAlive && this.blinkIframes <= 0) {
          const d = Math.hypot(
            p.pos.x - this.playerPos.x,
            p.pos.y - (this.playerPos.y + 1.05),
            p.pos.z - this.playerPos.z
          );
          if (d < 0.78 + p.spell.projectileRadius) {
            collided = true;
            break;
          }
        }
      }

      if (collided) {
        this.detonateProjectile(p, p.pos);
        this.scene.remove(p.mesh);
        disposeObject3D(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.mesh.position.copy(p.pos);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 9;
      if (p.spell.isBeamLike) {
        _v2.copy(p.pos).add(p.vel);
        p.mesh.lookAt(_v2);
      }

      if (Math.random() < 0.45 * this.particleScale) {
        this.spawnBurst(
          p.pos.x,
          p.pos.y,
          p.pos.z,
          p.reflected ? 0xfef08a : p.spell.primaryHex,
          1,
          1.4
        );
      }
    }
  }

  private animateRemoteWizards(dt: number): void {
    const safeDt = Math.max(0.001, dt);
    for (const w of this.remoteWizards.values()) {
      w.rig.root.visible = w.alive || w.rig.deathProgress < 0.99;
      if (!w.rig.root.visible) continue;

      w.rig.root.position.copy(w.pos);

      let diff = w.targetYaw - w.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      w.yaw += diff * Math.min(1, dt * 10);

      w.castRecoil = Math.max(0, w.castRecoil - dt * 2.4);
      w.hitFlash = Math.max(0, w.hitFlash - dt);

      const vx = this.mode === 'solo' ? w.vel.x : (w.pos.x - w.prevPos.x) / safeDt;
      const vy = this.mode === 'solo' ? w.vel.y : (w.pos.y - w.prevPos.y) / safeDt;
      const vz = this.mode === 'solo' ? w.vel.z : (w.pos.z - w.prevPos.z) / safeDt;
      const grounded =
        this.mode === 'solo'
          ? w.onGround
          : w.pos.y <= groundHeightAt(w.pos.x, w.pos.z, this.arenaId) + 0.14;

      _animInput.yaw = w.yaw;
      _animInput.pitch = w.pitch;
      _animInput.vx = vx;
      _animInput.vy = vy;
      _animInput.vz = vz;
      _animInput.onGround = grounded;
      _animInput.charging = w.charging;
      _animInput.castRecoil = Math.min(1, w.castRecoil * 3.1);
      _animInput.warding = w.warding;
      _animInput.hitFlash = w.hitFlash;
      _animInput.alive = w.alive;
      _animInput.activeRuneHex = RUNE_META[w.activeRune].hex;
      _animInput.seed = w.slotIndex;

      animateWizardRig(w.rig, _animInput, this.elapsed, dt);

      w.rig.hpBarGroup.lookAt(this.camera.position);
      const hpRatio = THREE.MathUtils.clamp(w.hp / w.maxHp, 0, 1);
      w.rig.hpBarFill.scale.x = Math.max(0.001, hpRatio);
      w.rig.hpBarFill.position.x = -(1 - hpRatio) * 0.55;
    }
  }

  private animateFirstPersonHands(dt: number): void {
    if (!this.fpHands || !this.fpHands.root.visible) return;
    const sway = Math.sin(this.elapsed * 2.6) * 0.014;
    const charge = this.isCharging ? Math.min(1, this.chargeTime / 0.85) : 0;

    this.fpHands.leftRing.rotation.z += dt * (2.2 + charge * 7);
    this.fpHands.rightRing.rotation.z -= dt * (2.2 + charge * 7);

    const pullIn = charge * 0.14;
    const recoilZ = this.recoilKick * 0.25;
    this.fpHands.leftHand.position.set(-0.44 + pullIn, -0.34 + sway, -0.68 + recoilZ);
    this.fpHands.rightHand.position.set(0.44 - pullIn, -0.34 - sway, -0.68 + recoilZ);

    if (this.isCharging) {
      this.fpHands.chargeCore.visible = true;
      this.fpHands.chargeCore.scale.setScalar(0.45 + charge * 1.3);
      this.fpHands.chargeCore.rotation.x += dt * 6;
      this.fpHands.chargeCore.rotation.y += dt * 8;
    } else {
      this.fpHands.chargeCore.visible = false;
    }

    if (this.wardTimer > 0) {
      this.fpHands.wardShield.visible = true;
      const perfect = this.wardElapsed <= this.wardPerfectWindow;
      this.fpHands.wardMat.emissive.setHex(perfect ? 0xfacc15 : 0x38bdf8);
      this.fpHands.wardMat.opacity = perfect ? 0.42 : 0.22;
      this.fpHands.wardShield.rotation.z += dt * 1.4;
    } else {
      this.fpHands.wardShield.visible = false;
    }
  }

  private stepPools(dt: number): void {
    let debrisDirty = false;
    for (let i = 0; i < this.debrisCount; i++) {
      const d = this.debrisPool[i];
      if (!d.active) continue;
      debrisDirty = true;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        _mat4.makeScale(0, 0, 0);
        this.debrisMesh.setMatrixAt(i, _mat4);
        continue;
      }
      d.vel.y -= 19.5 * dt;
      d.pos.addScaledVector(d.vel, dt);
      const floorY = groundHeightAt(d.pos.x, d.pos.z, this.arenaId) + d.scale * 0.2;
      if (d.pos.y < floorY && Math.hypot(d.pos.x, d.pos.z) <= ARENA_RADIUS + 1.5) {
        d.pos.y = floorY;
        d.vel.y = Math.abs(d.vel.y) * 0.38;
        d.vel.x *= 0.72;
        d.vel.z *= 0.72;
        d.rotVel.multiplyScalar(0.7);
      }
      d.rot.x += d.rotVel.x * dt;
      d.rot.y += d.rotVel.y * dt;
      d.rot.z += d.rotVel.z * dt;

      const fadeScale = d.scale * Math.min(1, d.life / 0.5);
      _quat.setFromEuler(d.rot);
      _scale.setScalar(fadeScale);
      _mat4.compose(d.pos, _quat, _scale);
      this.debrisMesh.setMatrixAt(i, _mat4);
    }
    if (debrisDirty) this.debrisMesh.instanceMatrix.needsUpdate = true;

    let partDirty = false;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      partDirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(0.95);
      const t = p.life / p.maxLife;
      _quat.identity();
      _scale.setScalar(p.scale * t);
      _mat4.compose(p.pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (partDirty) this.particleMesh.instanceMatrix.needsUpdate = true;

    for (const f of this.flashes) {
      if (f.life > 0) {
        f.life = Math.max(0, f.life - dt);
        f.light.intensity = f.peakIntensity * (f.life / f.maxLife);
      }
    }
  }

  // ==================== INPUT, GYRO & DOM EVENTS ====================

  private onDeviceMotion = (e: DeviceMotionEvent): void => {
    if (!this.gyroEnabled || this.phase !== 'playing' || !this.selfAlive) return;
    const rate = e.rotationRate;
    if (!rate) return;

    const now = performance.now();
    const dt =
      this.lastGyroTime > 0 ? Math.min(0.05, (now - this.lastGyroTime) / 1000) : 0.016;
    this.lastGyroTime = now;

    // Screen orientation aware mapping (landscape phones use alpha/beta/gamma cleanly)
    const angle =
      typeof screen !== 'undefined' && screen.orientation ? screen.orientation.angle : 0;
    const degToRad = Math.PI / 180;
    const rawAlpha = (rate.alpha ?? 0) * degToRad;
    const rawBeta = (rate.beta ?? 0) * degToRad;
    const rawGamma = (rate.gamma ?? 0) * degToRad;

    let yawRate = rawBeta;
    let pitchRate = rawAlpha;
    if (angle === 90) {
      yawRate = rawAlpha;
      pitchRate = -rawBeta;
    } else if (angle === 270 || angle === -90) {
      yawRate = -rawAlpha;
      pitchRate = rawBeta;
    } else {
      yawRate = rawGamma;
      pitchRate = rawAlpha;
    }

    const scale = 0.72 * this.gyroSensitivity;
    const ySign = this.invertY ? -1 : 1;
    this.targetYaw += THREE.MathUtils.clamp(yawRate * dt * scale, -0.14, 0.14);
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch + THREE.MathUtils.clamp(pitchRate * dt * scale * ySign, -0.14, 0.14),
      -Math.PI * 0.44,
      Math.PI * 0.44
    );
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onContextRestored = (): void => {
    this.applyGraphicsQuality();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

    if (e.code === 'Escape') {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
      return;
    }

    if (this.phase !== 'playing') return;

    const firstPress = !this.keys.has(e.code);
    this.keys.add(e.code);

    if (firstPress) {
      if (e.code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.triggerBlink();
      } else if (e.code === 'KeyF') {
        this.triggerWard();
      } else if (e.code === 'Digit1') {
        this.selectSlot(0);
      } else if (e.code === 'Digit2') {
        this.selectSlot(1);
      } else if (e.code === 'Digit3') {
        this.selectSlot(2);
      } else if (e.code === 'KeyQ') {
        this.cycleWeaveRune('left');
      } else if (e.code === 'KeyE') {
        this.cycleWeaveRune('right');
      } else if (e.code === 'KeyR') {
        this.triggerSkillVolley();
      } else if (e.code === 'KeyC') {
        this.triggerSkillBulwark();
      } else if (e.code === 'KeyV') {
        this.toggleCameraPerspective();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.resetMovementAndInputState();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || !this.selfAlive || this.isLoadingArena) return;
    if (performance.now() - this.lastTouchActivity < 650) return;
    const ySign = this.invertY ? -1 : 1;
    if (this.pointerLocked) {
      const sens = 0.0022 * this.lookSensitivity;
      this.targetYaw -= e.movementX * sens;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - e.movementY * sens * ySign,
        -Math.PI * 0.44,
        Math.PI * 0.44
      );
      if (this.lookSmoothing <= 0.02) {
        this.playerYaw = this.targetYaw;
        this.playerPitch = this.targetPitch;
      }
    } else if (this.mouseDragLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const sens = 0.004 * this.lookSensitivity;
      this.targetYaw -= dx * sens;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - dy * sens * ySign,
        -Math.PI * 0.44,
        Math.PI * 0.44
      );
      if (this.lookSmoothing <= 0.02) {
        this.playerYaw = this.targetYaw;
        this.playerPitch = this.targetPitch;
      }
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || !this.selfAlive || this.isLoadingArena) return;
    if (performance.now() - this.lastTouchActivity < 650) return;
    if (e.target !== this.renderer.domElement) return;
    sanctumAudio.unlock();

    if (!this.pointerLocked) {
      this.requestPointerLockSafe();
      this.mouseDragLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }

    if (e.button === 0) this.triggerCastStart();
    else if (e.button === 2) this.triggerWard();
  };

  private onMouseUp = (e: MouseEvent): void => {
    this.mouseDragLook = false;
    if (performance.now() - this.lastTouchActivity < 650) return;
    if (e.button === 0) this.triggerCastRelease();
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    this.selectSlot((this.activeSlot + dir + 3) % 3);
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('devicemotion', this.onDeviceMotion);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private buildRoster(): HudRosterEntry[] {
    const roster: HudRosterEntry[] = [
      {
        id: this.selfLanId ?? 'self',
        name: this.selfName,
        slotIndex: this.selfSlotIndex,
        team: this.selfTeam,
        hp: Math.ceil(this.playerHp),
        maxHp: this.playerMaxHp,
        shield: Math.ceil(this.playerShield),
        alive: this.selfAlive,
        kills: this.selfKills,
        roundsWon: this.playerRounds,
        isSelf: true,
        isHost: this.isHost,
      },
    ];
    for (const w of this.remoteWizards.values()) {
      roster.push({
        id: w.id,
        name: w.name,
        slotIndex: w.slotIndex,
        team: w.team,
        hp: Math.ceil(w.hp),
        maxHp: w.maxHp,
        shield: Math.ceil(w.shield),
        alive: w.alive,
        kills: w.kills,
        roundsWon: w.roundsWon,
        isSelf: false,
        isHost: w.isHost,
      });
    }
    roster.sort((a, b) => a.slotIndex - b.slotIndex);
    return roster;
  }

  private buildMatchStats(): PlayerMatchStats[] {
    if (this.mode === 'lan' && this.lanMatchStatsOverride && this.lanMatchStatsOverride.length > 0) {
      return [...this.lanMatchStatsOverride].sort(
        (a, b) => b.roundsWon - a.roundsWon || b.kills - a.kills || b.damageDealt - a.damageDealt
      );
    }

    const selfAcc =
      this.selfShotsFired > 0
        ? Math.min(100, Math.round((this.selfShotsHit / this.selfShotsFired) * 100))
        : 0;
    const stats: PlayerMatchStats[] = [
      {
        id: this.selfLanId ?? 'self',
        name: this.selfName,
        slotIndex: this.selfSlotIndex,
        team: this.selfTeam,
        isSelf: true,
        roundsWon: this.playerRounds,
        kills: this.selfKills,
        shotsFired: this.selfShotsFired,
        shotsHit: this.selfShotsHit,
        accuracy: selfAcc,
        blocksDestroyed: this.selfBlocksDestroyed,
        parries: this.parryCount,
        damageDealt: Math.round(this.selfDamageDealt),
      },
    ];

    for (const w of this.remoteWizards.values()) {
      const acc =
        w.shotsFired > 0 ? Math.min(100, Math.round((w.shotsHit / w.shotsFired) * 100)) : 0;
      stats.push({
        id: w.id,
        name: w.name,
        slotIndex: w.slotIndex,
        team: w.team,
        isSelf: false,
        roundsWon: w.roundsWon,
        kills: w.kills,
        shotsFired: w.shotsFired,
        shotsHit: w.shotsHit,
        accuracy: acc,
        blocksDestroyed: w.blocksDestroyed,
        parries: w.parries,
        damageDealt: Math.round(w.damageDealt),
      });
    }

    stats.sort(
      (a, b) => b.roundsWon - a.roundsWon || b.kills - a.kills || b.damageDealt - a.damageDealt
    );
    return stats;
  }

  private emitHud(): void {
    const activeRecipe = this.grimoire[this.activeSlot];
    const primaryRival = Array.from(this.remoteWizards.values())[0] ?? null;
    const roster = this.buildRoster();
    const matchStats = this.buildMatchStats();

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      arenaId: this.arenaId,
      lanMode: this.lanMode,
      eventsEnabled: this.eventsEnabled,
      cameraPerspective: this.cameraPerspective,
      hp: Math.ceil(this.playerHp),
      maxHp: this.playerMaxHp,
      shield: Math.ceil(this.playerShield),
      maxShield: this.playerMaxShield,
      mana: Math.floor(this.playerMana),
      maxMana: this.playerMaxMana,
      selfAlive: this.selfAlive,
      selfTeam: this.selfTeam,
      isHost: this.isHost,
      rivalName: primaryRival ? primaryRival.name : 'Waiting...',
      rivalHp: primaryRival ? Math.ceil(primaryRival.hp) : 0,
      rivalMaxHp: primaryRival ? primaryRival.maxHp : 100,
      rivalConnected: this.remoteWizards.size > 0,
      playerRounds: this.playerRounds,
      rivalRounds: primaryRival ? primaryRival.roundsWon : this.rivalRounds,
      teamRounds: [this.teamRounds[0], this.teamRounds[1]],
      roster,
      matchStats,
      roundNumber: this.roundNumber,
      roundsToWin: this.roundsToWin,
      roundTimer: Math.ceil(this.roundTimer),
      activeSlot: this.activeSlot,
      chargeRatio: this.isCharging ? Math.min(1, this.chargeTime / 0.85) : 0,
      wardActive: this.wardTimer > 0,
      wardCooldown: this.wardCooldown,
      wardMaxCooldown: this.wardMaxCooldown,
      blinkCooldown: this.blinkCooldown,
      blinkMaxCooldown: this.blinkMaxCooldown,
      skill1Cooldown: this.skill1Cooldown,
      skill1MaxCooldown: this.skill1MaxCooldown,
      skill2Cooldown: this.skill2Cooldown,
      skill2MaxCooldown: this.skill2MaxCooldown,
      slotCooldowns: [...this.slotCooldowns] as [number, number, number],
      slotMaxCooldowns: [
        this.computedSpells[0].cooldown,
        this.computedSpells[1].cooldown,
        this.computedSpells[2].cooldown,
      ],
      weaveRunes: [activeRecipe.runeA, activeRecipe.runeB],
      pointerLocked: this.pointerLocked,
      blocksDestroyed: this.blocksDestroyed,
      totalBlocks: this.totalInitialBlocks,
      parryCount: this.parryCount,
      hitMarkerTimer: this.hitMarkerTimer,
      parryBannerTimer: this.parryBannerTimer,
      damageFlash: this.damageFlash,
      roundWinner: this.roundWinner,
      matchWinner: this.matchWinner,
      roundWinnerLabel: this.roundWinnerLabel,
      matchWinnerLabel: this.matchWinnerLabel,
      activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
      buffs: { ...this.buffs },
      roomCode: this.roomCode,
      pingMs: this.pingMs,
      feed: this.feed,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.disconnectLan();
    this.exitPointerLockSafe();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('devicemotion', this.onDeviceMotion);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearProjectiles();
    this.clearNovas();
    this.clearMeteors();
    this.clearPowerups();
    this.clearRemoteWizards();
    for (const vis of this.destructibles.values()) {
      disposeObject3D(vis.group);
    }
    if (this.arenaGroup) disposeObject3D(this.arenaGroup);
    if (this.fpHands) disposeObject3D(this.fpHands.root);
    if (this.localWizardRig) disposeObject3D(this.localWizardRig.root);
    this.sharedBlockMats?.dispose();
    this.sharedBlockMats = null;

    this.resourceLoader.dispose();
    this.textures?.dispose();
    this.textures = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
