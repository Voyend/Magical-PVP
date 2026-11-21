import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENA_RADIUS,
  createInitialArenaBlocks,
  groundHeightAt,
  SPAWN_POINTS,
} from './arenaLayout';
import { sanctumAudio } from './audio';
import {
  buildDestructibleBlockMesh,
  buildFirstPersonHands,
  buildSanctumEnvironment,
  buildWizardRig,
  DestructibleVisual,
  FirstPersonHandsRig,
  WizardRig,
} from './models';
import { computeSpell, DEFAULT_GRIMOIRE, RUNE_META, RUNE_ORDER } from './spells';
import { buildWsUrl } from './serverConfig';
import { buildProceduralTextures, ProceduralTexturePack } from './textures';
import {
  ComputedSpell,
  DestructibleBlueprint,
  GameMode,
  GamePhase,
  HudSnapshot,
  KillFeedItem,
  RuneType,
  SpellRecipe,
} from './types';

// Reusable scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

interface ActiveProjectile {
  id: string;
  owner: 'player' | 'rival';
  spell: ComputedSpell;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  charge: number;
  age: number;
  maxAge: number;
  mesh: THREE.Group;
  reflected: boolean;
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
  private textures!: ProceduralTexturePack;

  // Environment & Actors
  private arenaGroup!: THREE.Group;
  private braziers: THREE.Mesh[] = [];
  private floaters: THREE.Object3D[] = [];
  private fpHands!: FirstPersonHandsRig;
  private rivalRig!: WizardRig;
  private destructibles = new Map<string, DestructibleVisual>();
  private projectiles: ActiveProjectile[] = [];

  // Pooled Debris & Particles (InstancedMesh)
  private debrisCount = 110;
  private debrisMesh!: THREE.InstancedMesh;
  private debrisPool: DebrisChunk[] = [];
  private particleCount = 260;
  private particleMesh!: THREE.InstancedMesh;
  private particlePool: GlowParticle[] = [];
  private flashes: DynamicFlash[] = [];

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
  private roundsToWin = 3;
  private roundNumber = 1;
  private playerRounds = 0;
  private rivalRounds = 0;
  private roundTimer = 120;
  private roundResetCountdown = 0;
  private roundWinner: 'player' | 'rival' | 'draw' | null = null;
  private matchWinner: 'player' | 'rival' | null = null;
  private blocksDestroyed = 0;
  private totalInitialBlocks = 0;
  private parryCount = 0;
  private feedCounter = 1;
  private feed: KillFeedItem[] = [];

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
  private playerPos = new THREE.Vector3(0, 0.52, 18.5);
  private playerVel = new THREE.Vector3();
  private playerYaw = 0;
  private playerPitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private lookSensitivity = 1.05;
  private lookDeadzone = 2;
  private lookSmoothing = 0.35;
  private invertY = false;
  private playerHeight = 1.72;
  private playerRadius = 0.55;
  private onGround = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private playerHp = 100;
  private playerMaxHp = 100;
  private playerMana = 100;
  private playerMaxMana = 100;
  private playerSlowTimer = 0;
  private playerBurnTimer = 0;
  private playerBurnTick = 0;

  // Player Skills (Charge, Ward/Parry, Blink)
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
  private fovKick = 0;

  // Feedback Timers
  private hitMarkerTimer = 0;
  private parryBannerTimer = 0;
  private damageFlash = 0;

  // Rival State (Solo Archmage AI or Remote LAN Wizard)
  private rivalId: string | null = null;
  private rivalName = 'Archmage Valen';
  private rivalConnected = true;
  private rivalPos = new THREE.Vector3(0, 0.52, -18.5);
  private rivalTargetPos = new THREE.Vector3(0, 0.52, -18.5);
  private rivalVel = new THREE.Vector3();
  private rivalYaw = Math.PI;
  private rivalTargetYaw = Math.PI;
  private rivalHp = 100;
  private rivalMaxHp = 100;
  private rivalWarding = false;
  private rivalCharging = 0;
  private rivalActiveRune: RuneType = 'ignis';
  private rivalSlowTimer = 0;
  private rivalHitFlash = 0;

  // Solo AI Brain
  private aiStrafeDir = 1;
  private aiStrafeTimer = 1.6;
  private aiCastCooldown = 1.8;
  private aiWindupTimer = 0;
  private aiWindupDuration = 0.58;
  private aiPendingSpell: ComputedSpell | null = null;
  private aiWardTimer = 0;
  private aiWardCooldown = 4.5;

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
  private selfSlotIndex: 0 | 1 = 0;
  private roomCode: string | null = null;
  private lanSyncAccum = 0;
  private pingMs = 0;
  private pingTimer = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = this.detectSoftwareGl();

    this.initRendererAndScene();
    this.initLighting();
    this.initPools();
    this.initWorldAndActors();
    this.bindEvents();

    // Pre-warm shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.emitHud();
    this.tick();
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
    const isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    const maxDpr = isTouchDevice ? 1.5 : 2;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr)
    );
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
    // Rich dusk-violet & amber horizon sky matching fog
    const horizonHex = 0x1d182b;
    this.scene.background = new THREE.Color(horizonHex);
    this.scene.fog = new THREE.FogExp2(horizonHex, 0.0115);

    // Mandatory studio environment map for crisp metallic brass & crystal reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      76,
      (this.container.clientWidth || window.innerWidth) /
        Math.max(1, this.container.clientHeight || window.innerHeight),
      0.1,
      320
    );
    this.scene.add(this.camera);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures = buildProceduralTextures(maxAniso);
  }

  private initLighting(): void {
    // Cool twilight sky / warm stone bounce hemisphere fill
    const hemi = new THREE.HemisphereLight(0x9bb4e8, 0x5c3e2e, 0.92);
    hemi.position.set(0, 45, 0);
    this.scene.add(hemi);

    // Warm golden-amber sunset directional key light with tight shadow frustum
    const sun = new THREE.DirectionalLight(0xffcf94, 2.25);
    sun.position.set(28, 42, 22);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 110;
    const d = 30;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    // Cool indigo rim backlight for strong wizard & pillar silhouette separation
    const rim = new THREE.DirectionalLight(0x7c8cff, 0.85);
    rim.position.set(-28, 18, -26);
    this.scene.add(rim);

    // Pooled dynamic spell flash point lights (max 3 active)
    for (let i = 0; i < 3; i++) {
      const light = new THREE.PointLight(0xff7733, 0, 14, 2);
      light.position.set(0, -50, 0);
      this.scene.add(light);
      this.flashes.push({ light, life: 0, maxLife: 0.3, peakIntensity: 0 });
    }
  }

  private initPools(): void {
    // Stone Debris InstancedMesh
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

    // Glowing Elemental Particles InstancedMesh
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

  private initWorldAndActors(): void {
    const env = buildSanctumEnvironment(this.textures, this.isSoftwareGl);
    this.arenaGroup = env.group;
    this.braziers = env.braziers;
    this.floaters = env.floaters;
    this.scene.add(this.arenaGroup);

    this.fpHands = buildFirstPersonHands();
    this.camera.add(this.fpHands.root);
    this.fpHands.root.visible = false;
    this.syncHandGems();

    this.rivalRig = buildWizardRig(this.textures, this.isSoftwareGl, 0xe11d48);
    this.rivalRig.root.position.copy(this.rivalPos);
    this.scene.add(this.rivalRig.root);

    this.rebuildDestructibles(createInitialArenaBlocks());
  }

  private rebuildDestructibles(blueprints: DestructibleBlueprint[]): void {
    for (const vis of this.destructibles.values()) {
      this.scene.remove(vis.group);
    }
    this.destructibles.clear();
    this.blocksDestroyed = 0;
    this.totalInitialBlocks = blueprints.length;

    for (const bp of blueprints) {
      if (bp.destroyed) {
        this.blocksDestroyed += 1;
        continue;
      }
      const vis = buildDestructibleBlockMesh(bp, this.textures, this.isSoftwareGl);
      this.updateBlockDamageVisual(vis);
      this.destructibles.set(bp.id, vis);
      this.scene.add(vis.group);
    }
  }

  private spawnSingleDestructible(bp: DestructibleBlueprint): void {
    if (this.destructibles.has(bp.id)) return;
    const vis = buildDestructibleBlockMesh(bp, this.textures, this.isSoftwareGl);
    vis.group.position.y = bp.y - bp.height; // rises up from the floor!
    this.destructibles.set(bp.id, vis);
    this.scene.add(vis.group);
    this.spawnBurst(bp.x, bp.y + 0.5, bp.z, 0xeab308, 18, 5.5);
    sanctumAudio.playCast('terra', 0.4);
  }

  // ==================== PUBLIC API FOR REACT UI ====================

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

  public startSoloMatch(): void {
    this.disconnectLan();
    sanctumAudio.unlock();
    this.mode = 'solo';
    this.rivalName = 'Archmage Valen';
    this.rivalConnected = true;
    this.roundNumber = 1;
    this.playerRounds = 0;
    this.rivalRounds = 0;
    this.parryCount = 0;
    this.matchWinner = null;
    this.feed = [];
    this.resetRoundEntities(0);
    this.phase = 'playing';
    this.fpHands.root.visible = true;
    this.pushFeed('Duel begun — Parry or shatter cover to break Valen!', '#f59e0b');
    this.requestPointerLockSafe();
    this.emitHud();
  }

  public connectLan(
    action: 'host' | 'join',
    wizardName: string,
    code?: string,
    serverUrl?: string
  ): void {
    this.disconnectLan();
    sanctumAudio.unlock();
    const wsUrl = buildWsUrl(serverUrl);

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: action === 'host' ? 'room:host' : 'room:join',
            name: wizardName || 'Archmage',
            code: code ?? '',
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
          this.rivalConnected = false;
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
    this.rivalId = null;
  }

  public returnToTitle(): void {
    this.disconnectLan();
    this.exitPointerLockSafe();
    this.phase = 'title';
    this.fpHands.root.visible = false;
    this.clearProjectiles();
    this.rebuildDestructibles(createInitialArenaBlocks());
    this.rivalRig.root.visible = true;
    this.rivalPos.set(0, groundHeightAt(0, -10), -10);
    this.rivalRig.root.position.copy(this.rivalPos);
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.phase !== 'playing' && this.phase !== 'paused') return;
    this.phase = paused ? 'paused' : 'playing';
    if (paused) {
      this.keys.clear();
      this.isCharging = false;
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
      this.startSoloMatch();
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
  }): void {
    this.lookSensitivity = THREE.MathUtils.clamp(opts.sensitivity, 0.2, 3.5);
    if (typeof opts.deadzone === 'number') {
      this.lookDeadzone = THREE.MathUtils.clamp(opts.deadzone, 0, 24);
    }
    this.lookSmoothing = THREE.MathUtils.clamp(opts.smoothing, 0, 1);
    this.invertY = Boolean(opts.invertY);
  }

  // Android / Touch Input Bridges
  public setTouchMove(nx: number, ny: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(nx, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(ny, -1, 1);
  }

  public addTouchLook(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    // Clamp extreme single-event spikes from palm/multi-touch glitches
    let cdx = THREE.MathUtils.clamp(dx, -110, 110);
    let cdy = THREE.MathUtils.clamp(dy, -110, 110);

    // Subtle micro-jitter deadzone gate (radial activation deadzone is also handled on pointerdown)
    const rawMag = Math.hypot(cdx, cdy);
    const microDeadzone = this.lookDeadzone * 0.14;
    if (rawMag <= microDeadzone) return;
    if (microDeadzone > 0 && rawMag > 0) {
      const scale = (rawMag - microDeadzone) / rawMag;
      cdx *= scale;
      cdy *= scale;
    }

    // Subtle precision/flick acceleration curve: fine aim on slow moves, crisp 180 turns on quick swipes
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

    // If user disables smoothing completely (0), apply immediately for zero latency
    if (this.lookSmoothing <= 0.02) {
      this.playerYaw = this.targetYaw;
      this.playerPitch = this.targetPitch;
    }
  }

  public triggerCastStart(): void {
    if (this.phase !== 'playing') return;
    sanctumAudio.unlock();
    if (this.slotCooldowns[this.activeSlot] > 0) return;
    this.isCharging = true;
    this.chargeTime = 0;
  }

  public triggerCastRelease(): void {
    if (!this.isCharging) return;
    this.isCharging = false;
    if (this.phase === 'playing') {
      this.firePlayerSpell();
    }
    this.chargeTime = 0;
  }

  public triggerWard(): void {
    if (this.phase !== 'playing') return;
    sanctumAudio.unlock();
    if (this.wardCooldown > 0 || this.wardTimer > 0) return;
    this.wardTimer = this.wardDuration;
    this.wardElapsed = 0;
    this.wardCooldown = this.wardMaxCooldown;
    sanctumAudio.playWardRaise();
    this.emitHud();
  }

  public triggerBlink(): void {
    if (this.phase !== 'playing') return;
    sanctumAudio.unlock();
    if (this.blinkCooldown > 0) return;
    this.blinkCooldown = this.blinkMaxCooldown;
    this.blinkIframes = 0.28;
    this.fovKick = 11;
    sanctumAudio.playBlink();

    this.getMoveDirection(_v1);
    if (_v1.lengthSq() < 0.01) {
      _v1.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    }
    _v1.normalize();

    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, 0xc084fc, 14, 4.5);

    // Step blink in increments so we don't teleport inside walls
    const totalDist = 6.8;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      this.playerPos.x += (_v1.x * totalDist) / steps;
      this.playerPos.z += (_v1.z * totalDist) / steps;
      this.resolveArenaAndBlockCollisions(this.playerPos, this.playerRadius);
    }
    this.playerPos.y = Math.max(this.playerPos.y, groundHeightAt(this.playerPos.x, this.playerPos.z));
    this.spawnBurst(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z, 0x38bdf8, 12, 4.0);
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    this.jumpBufferTimer = 0.13;
  }

  public requestPointerLockSafe(): void {
    try {
      const el = this.renderer.domElement;
      if (el && el.requestPointerLock && !('ontouchstart' in window)) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be unavailable in some sandboxes; drag-look fallback handles seamlessly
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

  // ==================== LAN MULTIPLAYER HANDLERS ====================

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
      if (sent > 0) {
        this.pingMs = Math.round(performance.now() - sent);
      }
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
      this.mode = 'lan';
      this.roomCode = String(msg.code ?? '');
      this.selfLanId = String(msg.selfId ?? '');
      this.selfSlotIndex = Number(msg.slotIndex ?? 0) === 1 ? 1 : 0;
      this.roundNumber = Number(msg.roundNumber ?? 1);
      this.playerRounds = 0;
      this.rivalRounds = 0;
      this.matchWinner = null;
      this.roundWinner = null;
      this.feed = [];

      const blocks = (msg.blocks as DestructibleBlueprint[]) ?? createInitialArenaBlocks();
      this.rebuildDestructibles(blocks);
      this.clearProjectiles();

      const sp = SPAWN_POINTS[this.selfSlotIndex];
      this.playerPos.set(sp.x, groundHeightAt(sp.x, sp.z), sp.z);
      this.playerVel.set(0, 0, 0);
      this.playerYaw = sp.yaw;
      this.targetYaw = sp.yaw;
      this.playerPitch = 0;
      this.targetPitch = 0;
      this.playerHp = this.playerMaxHp;
      this.playerMana = this.playerMaxMana;

      const players = (msg.players as Array<Record<string, unknown>>) ?? [];
      const other = players.find((p) => String(p.id) !== this.selfLanId);
      if (other) {
        this.applyRemotePlayerJoined(other);
      } else {
        this.rivalId = null;
        this.rivalConnected = false;
        this.rivalName = 'Waiting for rival...';
        this.rivalRig.root.visible = false;
      }

      this.phase = 'playing';
      this.fpHands.root.visible = true;
      this.pushFeed(`Joined LAN Room ${this.roomCode}`, '#38bdf8');
      this.callbacks.onLanStatus?.({
        connected: true,
        roomCode: this.roomCode,
        playersCount: players.length,
      });
      this.requestPointerLockSafe();
      this.emitHud();
      return;
    }

    if (type === 'player:joined') {
      const p = msg.player as Record<string, unknown>;
      if (p && String(p.id) !== this.selfLanId) {
        this.applyRemotePlayerJoined(p);
        this.pushFeed(`${this.rivalName} entered the Sanctum!`, '#f59e0b');
        this.emitHud();
      }
      return;
    }

    if (type === 'player:left') {
      if (String(msg.id) === this.rivalId) {
        this.rivalConnected = false;
        this.rivalRig.root.visible = false;
        this.pushFeed(`${this.rivalName} left the Sanctum.`, '#f87171');
        this.emitHud();
      }
      return;
    }

    if (type === 'player:state') {
      if (String(msg.id) !== this.rivalId) return;
      this.rivalTargetPos.set(
        Number(msg.x ?? this.rivalTargetPos.x),
        Number(msg.y ?? this.rivalTargetPos.y),
        Number(msg.z ?? this.rivalTargetPos.z)
      );
      this.rivalTargetYaw = Number(msg.yaw ?? this.rivalTargetYaw);
      this.rivalWarding = Boolean(msg.warding);
      this.rivalCharging = Number(msg.charging ?? 0);
      if (typeof msg.activeRune === 'string') {
        this.rivalActiveRune = msg.activeRune as RuneType;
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
      this.spawnProjectile('rival', spell, origin, vel, Number(msg.charge ?? 0), type === 'spell:parry');
      sanctumAudio.playCast(spell.recipe.runeA, Number(msg.charge ?? 0));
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

    if (type === 'player:hp') {
      const targetId = String(msg.targetId ?? '');
      const hp = Number(msg.hp ?? 100);
      const dmg = Number(msg.damage ?? 0);
      if (targetId === this.selfLanId) {
        this.playerHp = hp;
        this.damageFlash = Math.min(1, this.damageFlash + 0.65);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
        sanctumAudio.playHitConfirm(true);
        const kb = msg.knockback as [number, number, number] | undefined;
        if (kb) {
          this.playerVel.x += kb[0];
          this.playerVel.y += kb[1];
          this.playerVel.z += kb[2];
        }
      } else if (targetId === this.rivalId) {
        this.rivalHp = hp;
        this.rivalHitFlash = 0.22;
        this.hitMarkerTimer = 0.24;
        sanctumAudio.playHitConfirm(false);
        if (dmg > 0) {
          this.pushFeed(`Hit ${this.rivalName} for ${Math.round(dmg)}`, '#fbbf24');
        }
      }
      this.emitHud();
      return;
    }

    if (type === 'round:over') {
      const winnerId = msg.winnerId ? String(msg.winnerId) : null;
      const matchOver = Boolean(msg.matchOver);
      const scores = (msg.scores as Array<{ id: string; roundsWon: number }>) ?? [];
      for (const s of scores) {
        if (s.id === this.selfLanId) this.playerRounds = s.roundsWon;
        if (s.id === this.rivalId) this.rivalRounds = s.roundsWon;
      }
      const won = winnerId === this.selfLanId;
      this.roundWinner = winnerId ? (won ? 'player' : 'rival') : 'draw';
      sanctumAudio.playRoundEnd(won);
      if (matchOver) {
        this.matchWinner = won ? 'player' : 'rival';
        this.phase = 'match_over';
        this.exitPointerLockSafe();
      } else {
        this.phase = 'round_over';
      }
      this.emitHud();
      return;
    }

    if (type === 'round:start') {
      this.roundNumber = Number(msg.roundNumber ?? 1);
      const blocks = (msg.blocks as DestructibleBlueprint[]) ?? createInitialArenaBlocks();
      this.rebuildDestructibles(blocks);
      this.clearProjectiles();
      const players = (msg.players as Array<Record<string, unknown>>) ?? [];
      for (const p of players) {
        if (String(p.id) === this.selfLanId) {
          this.playerPos.set(Number(p.x), Number(p.y), Number(p.z));
          this.playerVel.set(0, 0, 0);
          this.playerYaw = Number(p.yaw);
          this.targetYaw = Number(p.yaw);
          this.playerPitch = 0;
          this.targetPitch = 0;
          this.playerHp = Number(p.hp);
          this.playerMana = this.playerMaxMana;
          this.playerRounds = Number(p.roundsWon ?? 0);
        } else {
          this.applyRemotePlayerJoined(p);
        }
      }
      this.roundWinner = null;
      this.matchWinner = null;
      this.phase = 'playing';
      this.pushFeed(`Round ${this.roundNumber} — Fight!`, '#f59e0b');
      this.emitHud();
    }
  }

  private applyRemotePlayerJoined(p: Record<string, unknown>): void {
    this.rivalId = String(p.id);
    this.rivalName = String(p.name ?? 'Rival Wizard');
    this.rivalConnected = true;
    this.rivalPos.set(Number(p.x ?? 0), Number(p.y ?? 0.52), Number(p.z ?? -18.5));
    this.rivalTargetPos.copy(this.rivalPos);
    this.rivalYaw = Number(p.yaw ?? Math.PI);
    this.rivalTargetYaw = this.rivalYaw;
    this.rivalHp = Number(p.hp ?? 100);
    this.rivalMaxHp = Number(p.maxHp ?? 100);
    this.rivalRounds = Number(p.roundsWon ?? 0);
    this.rivalRig.root.position.copy(this.rivalPos);
    this.rivalRig.root.visible = true;
  }

  // ==================== ROUND MANAGEMENT (SOLO) ====================

  private resetRoundEntities(playerSlot: 0 | 1): void {
    this.clearProjectiles();
    this.rebuildDestructibles(createInitialArenaBlocks());

    const pSpawn = SPAWN_POINTS[playerSlot];
    const rSpawn = SPAWN_POINTS[playerSlot === 0 ? 1 : 0];

    this.playerPos.set(pSpawn.x, groundHeightAt(pSpawn.x, pSpawn.z), pSpawn.z);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = pSpawn.yaw;
    this.targetYaw = pSpawn.yaw;
    this.playerPitch = 0;
    this.targetPitch = 0;
    this.playerHp = this.playerMaxHp;
    this.playerMana = this.playerMaxMana;
    this.playerSlowTimer = 0;
    this.playerBurnTimer = 0;
    this.isCharging = false;
    this.chargeTime = 0;
    this.wardTimer = 0;
    this.wardCooldown = 0;
    this.blinkCooldown = 0;
    this.slotCooldowns = [0, 0, 0];

    this.rivalPos.set(rSpawn.x, groundHeightAt(rSpawn.x, rSpawn.z), rSpawn.z);
    this.rivalTargetPos.copy(this.rivalPos);
    this.rivalVel.set(0, 0, 0);
    this.rivalYaw = rSpawn.yaw;
    this.rivalTargetYaw = rSpawn.yaw;
    this.rivalHp = this.rivalMaxHp;
    this.rivalWarding = false;
    this.rivalCharging = 0;
    this.rivalSlowTimer = 0;
    this.aiWindupTimer = 0;
    this.aiPendingSpell = null;
    this.aiCastCooldown = 1.6;
    this.rivalRig.root.position.copy(this.rivalPos);
    this.rivalRig.root.visible = true;

    this.roundTimer = 120;
    this.roundWinner = null;
  }

  private finishSoloRound(winner: 'player' | 'rival' | 'draw'): void {
    if (this.phase !== 'playing') return;
    this.roundWinner = winner;
    if (winner === 'player') this.playerRounds += 1;
    else if (winner === 'rival') this.rivalRounds += 1;

    sanctumAudio.playRoundEnd(winner === 'player');

    if (this.playerRounds >= this.roundsToWin || this.rivalRounds >= this.roundsToWin) {
      this.matchWinner = this.playerRounds >= this.roundsToWin ? 'player' : 'rival';
      this.phase = 'match_over';
      this.exitPointerLockSafe();
    } else {
      this.phase = 'round_over';
      this.roundResetCountdown = 2.8;
    }
    this.emitHud();
  }

  // ==================== SPELLCASTING & PROJECTILES ====================

  private syncHandGems(): void {
    const spell = this.computedSpells[this.activeSlot];
    this.fpHands.leftGemMat.emissive.setHex(spell.primaryHex);
    this.fpHands.rightGemMat.emissive.setHex(spell.secondaryHex);
    this.fpHands.chargeCoreMat.emissive.setHex(spell.primaryHex);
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

    // Compute camera forward direction
    _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    _fwd.set(0, 0, -1).applyEuler(_euler).normalize();

    // Special Terra+Terra: Conjure a Destructible Runic Stone Bastion right in front of caster!
    if (spell.spawnsBastion) {
      const dist = 4.6;
      const bx = this.playerPos.x + _fwd.x * dist;
      const bz = this.playerPos.z + _fwd.z * dist;
      const clampedDist = Math.hypot(bx, bz);
      if (clampedDist < ARENA_RADIUS - 2.2) {
        const bp: DestructibleBlueprint = {
          id: `bastion-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          kind: 'bastion',
          x: bx,
          y: groundHeightAt(bx, bz),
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

    const origin = new THREE.Vector3(
      this.playerPos.x + _fwd.x * 0.85,
      this.playerPos.y + this.playerHeight - 0.18 + _fwd.y * 0.65,
      this.playerPos.z + _fwd.z * 0.85
    );
    const speed = spell.speed * (1 + chargeRatio * 0.22);
    const velocity = _fwd.clone().multiplyScalar(speed);
    if (spell.recipe.shape === 'mortar') {
      velocity.y += 5.8;
    }

    const projId = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    this.spawnProjectile('player', spell, origin, velocity, chargeRatio, false, projId);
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
    owner: 'player' | 'rival',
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
      spell,
      pos: origin.clone(),
      vel: velocity.clone(),
      charge,
      age: 0,
      maxAge: 4.5,
      mesh: group,
      reflected,
    });
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];
  }

  private detonateProjectile(proj: ActiveProjectile, hitPos: THREE.Vector3): void {
    const spell = proj.spell;
    const chargeBoost = 1 + proj.charge * 0.35;
    const reflectBoost = proj.reflected ? 1.35 : 1;
    const blastRadius = spell.blastRadius * (1 + proj.charge * 0.25);

    this.spawnBurst(hitPos.x, hitPos.y, hitPos.z, spell.primaryHex, 20, 7.5);
    this.spawnBurst(hitPos.x, hitPos.y, hitPos.z, spell.secondaryHex, 10, 5.0);
    this.spawnFlash(hitPos.x, hitPos.y + 0.3, hitPos.z, spell.primaryHex, 8.5, 0.24);

    let shatteredAny = false;

    // 1. Structural Demolition Check against all destructibles within blastRadius
    const structDmg = spell.structureDamage * (1 + proj.charge * 0.5) * reflectBoost;
    for (const vis of Array.from(this.destructibles.values())) {
      const bp = vis.blueprint;
      if (bp.destroyed) continue;
      const cx = bp.x;
      const cy = bp.y + bp.height * 0.5;
      const cz = bp.z;
      const halfDiag = Math.hypot(bp.width * 0.5, bp.height * 0.5, bp.depth * 0.5);
      const dist = Math.hypot(hitPos.x - cx, hitPos.y - cy, hitPos.z - cz) - halfDiag * 0.65;
      if (dist <= blastRadius) {
        const falloff = THREE.MathUtils.clamp(1 - Math.max(0, dist) / (blastRadius + 0.5), 0.35, 1);
        const applied = structDmg * falloff;

        // In LAN mode, only projectile owner reports block damage to authoritative server
        if (this.mode === 'lan') {
          if (proj.owner === 'player' && this.ws?.readyState === WebSocket.OPEN) {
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
            this.shatterDestructibleVisual(vis, spell.recipe.runeA);
            if (bp.kind === 'obelisk' && proj.owner === 'player') {
              this.playerMana = Math.min(this.playerMaxMana, this.playerMana + 40);
              this.pushFeed('Mana Obelisk shattered (+40 Mana)!', '#38bdf8');
            }
          } else {
            this.updateBlockDamageVisual(vis);
          }
        }
      }
    }

    // 2. Splash Damage Check on Wizards
    const directWizardDmg = spell.damage * chargeBoost * reflectBoost;
    if (proj.owner === 'player' && this.rivalConnected && this.rivalHp > 0) {
      const rDist = Math.hypot(
        hitPos.x - this.rivalPos.x,
        hitPos.y - (this.rivalPos.y + 1.05),
        hitPos.z - this.rivalPos.z
      );
      if (rDist <= blastRadius + 0.55) {
        const falloff = rDist < 1.1 ? 1.0 : THREE.MathUtils.clamp(1 - rDist / (blastRadius + 0.8), 0.25, 0.9);
        let dmg = directWizardDmg * falloff;
        if (this.rivalWarding) {
          dmg *= 0.3;
          this.spawnBurst(this.rivalPos.x, this.rivalPos.y + 1.1, this.rivalPos.z, 0x38bdf8, 12, 5);
        }
        const kbDir = _v1.set(
          this.rivalPos.x - hitPos.x,
          0.35,
          this.rivalPos.z - hitPos.z
        ).normalize();

        if (this.mode === 'lan') {
          if (this.ws?.readyState === WebSocket.OPEN && this.rivalId) {
            this.ws.send(
              JSON.stringify({
                type: 'player:hit',
                targetId: this.rivalId,
                damage: dmg,
                spellName: spell.name,
                knockback: [
                  kbDir.x * spell.knockback * 0.45,
                  3.2,
                  kbDir.z * spell.knockback * 0.45,
                ],
              })
            );
          }
        } else {
          this.rivalHp = Math.max(0, this.rivalHp - dmg);
          this.rivalHitFlash = 0.22;
          this.hitMarkerTimer = 0.24;
          if (spell.slowDuration > 0) this.rivalSlowTimer = Math.max(this.rivalSlowTimer, spell.slowDuration);
          this.rivalVel.x += kbDir.x * spell.knockback * 0.5;
          this.rivalVel.z += kbDir.z * spell.knockback * 0.5;
          sanctumAudio.playHitConfirm(false);
          if (dmg >= 22) this.hitstopTimer = 0.045;
          if (this.rivalHp <= 0) {
            this.pushFeed(`Banished ${this.rivalName} with ${spell.name}!`, spell.primaryColor);
            this.spawnBurst(this.rivalPos.x, this.rivalPos.y + 1.1, this.rivalPos.z, 0xf59e0b, 32, 9);
            this.finishSoloRound('player');
          }
        }
      }
    } else if (proj.owner === 'rival' && this.mode === 'solo' && this.playerHp > 0 && this.blinkIframes <= 0) {
      const pDist = Math.hypot(
        hitPos.x - this.playerPos.x,
        hitPos.y - (this.playerPos.y + 1.0),
        hitPos.z - this.playerPos.z
      );
      if (pDist <= blastRadius + 0.5) {
        const falloff = pDist < 1.15 ? 1.0 : THREE.MathUtils.clamp(1 - pDist / (blastRadius + 0.8), 0.25, 0.85);
        let dmg = directWizardDmg * falloff;
        if (this.wardTimer > 0) {
          dmg *= 0.28;
          this.pushFeed('Arcane Ward mitigated blast!', '#38bdf8');
        }
        this.playerHp = Math.max(0, this.playerHp - dmg);
        this.damageFlash = Math.min(1, this.damageFlash + 0.65);
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.45);
        if (spell.slowDuration > 0) this.playerSlowTimer = Math.max(this.playerSlowTimer, spell.slowDuration);
        if (spell.burnDamage > 0) this.playerBurnTimer = 2.5;
        sanctumAudio.playHitConfirm(true);

        const kbDir = _v1.set(
          this.playerPos.x - hitPos.x,
          0.25,
          this.playerPos.z - hitPos.z
        ).normalize();
        this.playerVel.x += kbDir.x * spell.knockback * 0.5;
        this.playerVel.y += 3.0;
        this.playerVel.z += kbDir.z * spell.knockback * 0.5;

        if (this.playerHp <= 0) {
          this.pushFeed(`Defeated by ${this.rivalName}'s ${spell.name}`, '#f43f5e');
          this.finishSoloRound('rival');
        }
      }
    }

    sanctumAudio.playImpact(blastRadius > 3, shatteredAny);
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
      // Glowing molten fracture seams intensify as structure weakens
      vis.mainMaterial.emissiveIntensity = ratio > 0.12 ? ratio * 2.2 : 0;
    } else {
      vis.mainMaterial.emissiveIntensity = 0.75 + ratio * 1.8;
    }
  }

  private shatterDestructibleVisual(vis: DestructibleVisual, rune: RuneType): void {
    const bp = vis.blueprint;
    this.scene.remove(vis.group);
    this.destructibles.delete(bp.id);
    this.blocksDestroyed += 1;

    // Spawn 16 tumbling rigid-body stone/crystal rubble chunks!
    const chunkColor =
      bp.kind === 'obelisk'
        ? 0x38bdf8
        : bp.kind === 'bastion'
        ? 0xd29c54
        : 0xa69483;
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
      bp.kind === 'obelisk' ? 0x67e8f9 : RUNE_META[rune].hex,
      18,
      7.2
    );

    if (bp.kind === 'obelisk') {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
    }

    // Drop any stacked blocks resting directly above this shattered segment!
    for (const other of this.destructibles.values()) {
      const ob = other.blueprint;
      if (
        !ob.destroyed &&
        Math.hypot(ob.x - bp.x, ob.z - bp.z) < 0.4 &&
        ob.y > bp.y + 0.1
      ) {
        ob.y = Math.max(groundHeightAt(ob.x, ob.z), ob.y - bp.height);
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
    let spawned = 0;
    for (let i = 0; i < this.debrisCount && spawned < count; i++) {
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
    let spawned = 0;
    for (let i = 0; i < this.particleCount && spawned < count; i++) {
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
    // 1. Keep inside floating sky-sanctum terrace rim
    const maxR = ARENA_RADIUS - 1.3;
    const dist = Math.hypot(pos.x, pos.z);
    if (dist > maxR) {
      const k = maxR / dist;
      pos.x *= k;
      pos.z *= k;
    }

    // 2. Oriented horizontal collision against active destructible blocks
    for (const vis of this.destructibles.values()) {
      const bp = vis.blueprint;
      if (bp.destroyed) continue;
      // Ignore if player is standing cleanly above or far below block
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
    let moveF = 0;
    let moveR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    // Combine with Android touch joystick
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
    this.elapsed += dt;

    // Simulation Hitstop freeze frames for juicy heavy impacts & Perfect Parries
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    } else {
      this.stepWorld(dt);
    }

    this.renderer.render(this.scene, this.camera);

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
    // Animate ambient arena braziers & distant floating aqueduct ruins
    for (let i = 0; i < this.braziers.length; i++) {
      const b = this.braziers[i];
      b.rotation.y += dt * 1.4;
      b.position.y = 2.45 + Math.sin(this.elapsed * 3.5 + i) * 0.08;
    }
    for (let i = 0; i < this.floaters.length; i++) {
      const f = this.floaters[i];
      f.position.y += Math.sin(this.elapsed * 0.6 + i * 1.4) * dt * 0.25;
    }
    // Animate destructible block settle & obelisk crystal rings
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
      // Atmospheric slow sweeping camera pan over the Sky-Sanctum
      const camAngle = this.elapsed * 0.14;
      this.camera.position.set(
        Math.cos(camAngle) * 23.5,
        10.5 + Math.sin(this.elapsed * 0.35) * 1.4,
        Math.sin(camAngle) * 23.5
      );
      this.camera.lookAt(0, 2.2, 0);
      this.animateRivalVisuals(dt);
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
      } else {
        this.stepLanNetworking(dt);
      }
      this.stepProjectiles(dt);
    }

    this.animateRivalVisuals(dt);
    this.animateFirstPersonHands(dt);
    this.stepPools(dt);

    // Decay HUD feedback timers
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.parryBannerTimer = Math.max(0, this.parryBannerTimer - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.9);
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 12, dt);
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 8, dt);

    const targetFov = 76 + this.fovKick - (this.isCharging ? 4.5 : 0);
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
    // Round timer (Solo mode)
    if (this.mode === 'solo') {
      this.roundTimer = Math.max(0, this.roundTimer - dt);
      if (this.roundTimer <= 0) {
        const winner =
          this.playerHp > this.rivalHp
            ? 'player'
            : this.rivalHp > this.playerHp
            ? 'rival'
            : 'draw';
        this.finishSoloRound(winner);
        return;
      }
    }

    // Cooldowns & Mana Regeneration
    for (let i = 0; i < 3; i++) {
      this.slotCooldowns[i] = Math.max(0, this.slotCooldowns[i] - dt);
    }
    this.wardCooldown = Math.max(0, this.wardCooldown - dt);
    this.blinkCooldown = Math.max(0, this.blinkCooldown - dt);
    this.blinkIframes = Math.max(0, this.blinkIframes - dt);
    this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);

    if (this.wardTimer > 0) {
      this.wardTimer = Math.max(0, this.wardTimer - dt);
      this.wardElapsed += dt;
    }

    if (this.isCharging) {
      this.chargeTime = Math.min(1.0, this.chargeTime + dt);
    }

    // Burn DOT tick
    if (this.playerBurnTimer > 0 && this.mode === 'solo') {
      this.playerBurnTimer -= dt;
      this.playerBurnTick += dt;
      if (this.playerBurnTick >= 0.6) {
        this.playerBurnTick = 0;
        this.playerHp = Math.max(1, this.playerHp - 2);
      }
    }

    const manaRegen = this.isCharging ? 5 : 15;
    this.playerMana = Math.min(this.playerMaxMana, this.playerMana + manaRegen * dt);

    // Horizontal Movement
    const speedBase = this.playerSlowTimer > 0 ? 5.2 : 8.6;
    const speed = this.isCharging ? speedBase * 0.78 : speedBase;
    this.getMoveDirection(_v1);

    const accel = this.onGround ? 14 : 6;
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _v1.x * speed, accel, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _v1.z * speed, accel, dt);

    // Jump with Coyote Time & Input Buffer
    if (this.onGround) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.playerVel.y = 8.4;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    // Gravity
    this.playerVel.y -= 22.0 * dt;

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    this.playerPos.y += this.playerVel.y * dt;

    this.resolveArenaAndBlockCollisions(this.playerPos, this.playerRadius);

    // Floor & Block-Top Grounding
    let floorY = groundHeightAt(this.playerPos.x, this.playerPos.z);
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

    // Smooth frame-rate-independent camera damping toward targetYaw/targetPitch
    if (this.lookSmoothing > 0.02) {
      // Smoothing 0.05..1.0 maps to lambda 52..14 (high = snappy silk, low = heavier cine glide)
      const lambda = THREE.MathUtils.lerp(52, 14, this.lookSmoothing);
      this.playerYaw = THREE.MathUtils.damp(this.playerYaw, this.targetYaw, lambda, dt);
      this.playerPitch = THREE.MathUtils.damp(this.playerPitch, this.targetPitch, lambda, dt);
    } else {
      this.playerYaw = this.targetYaw;
      this.playerPitch = this.targetPitch;
    }

    // Position Camera with Subtle Headbob & Trauma Camera Shake
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const bob = this.onGround ? Math.sin(this.elapsed * 10.5) * Math.min(1, horizSpeed / 8) * 0.055 : 0;
    const shake = this.shakeTrauma * this.shakeTrauma;
    const sx = (Math.random() - 0.5) * shake * 0.28;
    const sy = (Math.random() - 0.5) * shake * 0.28;

    this.camera.position.set(
      this.playerPos.x + sx,
      this.playerPos.y + this.playerHeight + bob + sy,
      this.playerPos.z
    );
    _euler.set(
      this.playerPitch + this.recoilKick * 0.32 + sy * 0.25,
      this.playerYaw + sx * 0.25,
      0,
      'YXZ'
    );
    this.camera.quaternion.setFromEuler(_euler);
  }

  private stepSoloAi(dt: number): void {
    if (this.rivalHp <= 0) return;

    this.rivalSlowTimer = Math.max(0, this.rivalSlowTimer - dt);
    this.aiWardCooldown = Math.max(0, this.aiWardCooldown - dt);
    if (this.aiWardTimer > 0) {
      this.aiWardTimer = Math.max(0, this.aiWardTimer - dt);
      this.rivalWarding = this.aiWardTimer > 0;
    }

    // Face toward player
    const toPlayerX = this.playerPos.x - this.rivalPos.x;
    const toPlayerZ = this.playerPos.z - this.rivalPos.z;
    const dist = Math.hypot(toPlayerX, toPlayerZ);
    this.rivalTargetYaw = Math.atan2(toPlayerX, toPlayerZ);

    // Dynamic Strafe + Preferred Dueling Distance (11m–19m)
    this.aiStrafeTimer -= dt;
    if (this.aiStrafeTimer <= 0) {
      this.aiStrafeTimer = 1.1 + Math.random() * 1.4;
      this.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
    }

    const dirX = toPlayerX / Math.max(0.001, dist);
    const dirZ = toPlayerZ / Math.max(0.001, dist);
    const strafeX = -dirZ * this.aiStrafeDir;
    const strafeZ = dirX * this.aiStrafeDir;

    let radialPush = 0;
    if (dist > 19) radialPush = 0.65;
    else if (dist < 10) radialPush = -0.65;

    const aiSpeed = (this.rivalSlowTimer > 0 ? 3.5 : 5.8 + (this.roundNumber - 1) * 0.45);
    const desiredVx = (strafeX * 0.85 + dirX * radialPush) * aiSpeed;
    const desiredVz = (strafeZ * 0.85 + dirZ * radialPush) * aiSpeed;

    this.rivalVel.x = THREE.MathUtils.damp(this.rivalVel.x, desiredVx, 7, dt);
    this.rivalVel.z = THREE.MathUtils.damp(this.rivalVel.z, desiredVz, 7, dt);
    this.rivalPos.x += this.rivalVel.x * dt;
    this.rivalPos.z += this.rivalVel.z * dt;
    this.resolveArenaAndBlockCollisions(this.rivalPos, 0.65);
    this.rivalPos.y = groundHeightAt(this.rivalPos.x, this.rivalPos.z);

    // Reactively raise ward occasionally when player projectile approaches
    if (this.aiWardCooldown <= 0 && !this.rivalWarding) {
      for (const p of this.projectiles) {
        if (p.owner === 'player' && p.pos.distanceTo(this.rivalPos) < 6.5) {
          if (Math.random() < 0.35 + this.roundNumber * 0.08) {
            this.aiWardTimer = 0.65;
            this.rivalWarding = true;
            this.aiWardCooldown = 5.2;
          }
          break;
        }
      }
    }

    // Spell Windup Telegraph & Casting (fair, readable window to Parry!)
    if (this.aiWindupTimer > 0 && this.aiPendingSpell) {
      this.aiWindupTimer -= dt;
      this.rivalCharging = 1 - Math.max(0, this.aiWindupTimer / this.aiWindupDuration);
      if (this.aiWindupTimer <= 0) {
        const spell = this.aiPendingSpell;
        this.aiPendingSpell = null;
        this.rivalCharging = 0;

        // Slight lead-aim toward player
        const origin = new THREE.Vector3(
          this.rivalPos.x + dirX * 0.85,
          this.rivalPos.y + 1.38,
          this.rivalPos.z + dirZ * 0.85
        );
        const travelEst = dist / Math.max(12, spell.speed);
        const aimX = this.playerPos.x + this.playerVel.x * travelEst * 0.35;
        const aimY = this.playerPos.y + 1.25;
        const aimZ = this.playerPos.z + this.playerVel.z * travelEst * 0.35;
        const vel = new THREE.Vector3(aimX - origin.x, aimY - origin.y, aimZ - origin.z)
          .normalize()
          .multiplyScalar(spell.speed * 0.86);
        if (spell.recipe.shape === 'mortar') {
          vel.y += 4.8;
        }

        this.spawnProjectile('rival', spell, origin, vel, 0.25);
        sanctumAudio.playCast(spell.recipe.runeA, 0.3);
        this.aiCastCooldown = Math.max(1.05, 2.25 - this.roundNumber * 0.18 + Math.random() * 0.7);
      }
    } else {
      this.rivalCharging = 0;
      this.aiCastCooldown -= dt;
      if (this.aiCastCooldown <= 0) {
        const aiSpells: SpellRecipe[] = [
          { id: 'ai1', runeA: 'ignis', runeB: 'ignis', shape: 'orb', augment: 'siege' },
          { id: 'ai2', runeA: 'glacies', runeB: 'fulgur', shape: 'lance', augment: 'swiftcast' },
          { id: 'ai3', runeA: 'ignis', runeB: 'terra', shape: 'mortar', augment: 'siege' },
          { id: 'ai4', runeA: 'fulgur', runeB: 'terra', shape: 'orb', augment: 'overcharge' },
        ];
        const pick = aiSpells[Math.floor(Math.random() * aiSpells.length)];
        this.aiPendingSpell = computeSpell(pick);
        this.rivalActiveRune = pick.runeA;
        this.aiWindupDuration = Math.max(0.45, 0.64 - this.roundNumber * 0.04);
        this.aiWindupTimer = this.aiWindupDuration;
      }
    }
  }

  private stepLanNetworking(dt: number): void {
    // Smooth interpolation of remote rival wizard
    if (this.rivalConnected) {
      this.rivalPos.x = THREE.MathUtils.damp(this.rivalPos.x, this.rivalTargetPos.x, 14, dt);
      this.rivalPos.y = THREE.MathUtils.damp(this.rivalPos.y, this.rivalTargetPos.y, 14, dt);
      this.rivalPos.z = THREE.MathUtils.damp(this.rivalPos.z, this.rivalTargetPos.z, 14, dt);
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
          yaw: this.playerYaw + Math.PI, // orient model front toward look direction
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
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.vel.y -= p.spell.gravity * dt;
      const stepDist = p.vel.length() * dt;
      const subSteps = Math.max(1, Math.ceil(stepDist / 0.45));
      const subDt = dt / subSteps;
      let collided = false;

      for (let s = 0; s < subSteps; s++) {
        p.pos.addScaledVector(p.vel, subDt);

        // 1. Check Perfect Parry / Arcane Ward Deflection on incoming rival spell!
        if (p.owner === 'rival' && this.wardTimer > 0) {
          const distToCam = p.pos.distanceTo(this.camera.position);
          if (distToCam < 2.25) {
            if (this.wardElapsed <= this.wardPerfectWindow) {
              // PERFECT PARRY! Reflect spell straight back toward player's crosshair!
              p.owner = 'player';
              p.reflected = true;
              p.age = 0;
              _euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
              _fwd.set(0, 0, -1).applyEuler(_euler).normalize();
              const newSpd = Math.max(36, p.vel.length() * 1.45);
              p.vel.copy(_fwd).multiplyScalar(newSpd);
              p.pos.copy(this.camera.position).addScaledVector(_fwd, 1.4);

              this.parryCount += 1;
              this.parryBannerTimer = 1.15;
              this.hitstopTimer = 0.058;
              this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
              this.playerMana = Math.min(this.playerMaxMana, this.playerMana + 28);
              this.spawnBurst(p.pos.x, p.pos.y, p.pos.z, 0xfef08a, 24, 7.5);
              sanctumAudio.playPerfectParry();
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
        }

        // 2. Floor hit
        const gY = groundHeightAt(p.pos.x, p.pos.z);
        if (p.pos.y <= gY + 0.12 && Math.hypot(p.pos.x, p.pos.z) <= ARENA_RADIUS + 2) {
          collided = true;
          break;
        }

        // 3. Destructible structure hit
        if (this.checkPointInDestructible(p.pos, p.spell.projectileRadius)) {
          collided = true;
          break;
        }

        // 4. Direct Rival hit
        if (p.owner === 'player' && this.rivalConnected && this.rivalHp > 0) {
          const d = Math.hypot(
            p.pos.x - this.rivalPos.x,
            p.pos.y - (this.rivalPos.y + 1.05),
            p.pos.z - this.rivalPos.z
          );
          if (d < 0.92 + p.spell.projectileRadius) {
            collided = true;
            break;
          }
        }

        // 5. Direct Player hit
        if (p.owner === 'rival' && this.blinkIframes <= 0) {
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

      // Subtle elemental particle trail
      if (Math.random() < 0.45) {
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

  private animateRivalVisuals(dt: number): void {
    if (!this.rivalRig.root.visible) return;
    this.rivalRig.root.position.copy(this.rivalPos);

    // Smooth angle damping
    let diff = this.rivalTargetYaw - this.rivalYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.rivalYaw += diff * Math.min(1, dt * 10);
    this.rivalRig.bodyGroup.rotation.y = this.rivalYaw;

    // Gentle levitation & spinning halo
    this.rivalRig.bodyGroup.position.y = Math.sin(this.elapsed * 3.2) * 0.06;
    this.rivalRig.halo.rotation.z += dt * 1.6;
    this.rivalRig.leftHand.position.y = 1.25 + Math.sin(this.elapsed * 4.2) * 0.07;
    this.rivalRig.rightHand.position.y = 1.25 + Math.cos(this.elapsed * 4.2) * 0.07;

    // Windup Charge Telegraph Orb (high-visibility cue!)
    if (this.rivalCharging > 0.02) {
      this.rivalRig.chargeOrb.visible = true;
      const sc = 0.35 + this.rivalCharging * 1.15;
      this.rivalRig.chargeOrb.scale.setScalar(sc);
      this.rivalRig.chargeOrb.rotation.y += dt * 8;
      this.rivalRig.chargeOrbMat.emissive.setHex(RUNE_META[this.rivalActiveRune].hex);
    } else {
      this.rivalRig.chargeOrb.visible = false;
    }

    // Arcane Ward dome
    this.rivalRig.wardMesh.visible = this.rivalWarding;
    if (this.rivalWarding) {
      this.rivalRig.wardMesh.rotation.y += dt * 2.5;
    }

    // Hit flash tint
    if (this.rivalHitFlash > 0) {
      this.rivalHitFlash = Math.max(0, this.rivalHitFlash - dt);
      this.rivalRig.robeMat.emissive.setHex(0xff5533);
      this.rivalRig.robeMat.emissiveIntensity = this.rivalHitFlash * 5.0;
    } else {
      this.rivalRig.robeMat.emissiveIntensity = 0;
    }

    // Billboard diegetic health bar toward camera
    this.rivalRig.hpBarGroup.lookAt(this.camera.position);
    const hpRatio = THREE.MathUtils.clamp(this.rivalHp / this.rivalMaxHp, 0, 1);
    this.rivalRig.hpBarFill.scale.x = Math.max(0.001, hpRatio);
    this.rivalRig.hpBarFill.position.x = -(1 - hpRatio) * 0.55;
  }

  private animateFirstPersonHands(dt: number): void {
    if (!this.fpHands.root.visible) return;
    const sway = Math.sin(this.elapsed * 2.6) * 0.014;
    const charge = this.isCharging ? Math.min(1, this.chargeTime / 0.85) : 0;

    this.fpHands.leftRing.rotation.z += dt * (2.2 + charge * 7);
    this.fpHands.rightRing.rotation.z -= dt * (2.2 + charge * 7);

    // Pull gauntlets inward when charging or recoil backward on cast
    const pullIn = charge * 0.14;
    const recoilZ = this.recoilKick * 0.25;
    this.fpHands.leftHand.position.set(-0.44 + pullIn, -0.34 + sway, -0.68 + recoilZ);
    this.fpHands.rightHand.position.set(0.44 - pullIn, -0.34 - sway, -0.68 + recoilZ);

    // Central Spell Charge Core
    if (this.isCharging) {
      this.fpHands.chargeCore.visible = true;
      this.fpHands.chargeCore.scale.setScalar(0.45 + charge * 1.3);
      this.fpHands.chargeCore.rotation.x += dt * 6;
      this.fpHands.chargeCore.rotation.y += dt * 8;
    } else {
      this.fpHands.chargeCore.visible = false;
    }

    // First-person Hexagonal Parry Ward Barrier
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
    // 1. Update Rigid-Body Rubble Debris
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
      const floorY = groundHeightAt(d.pos.x, d.pos.z) + d.scale * 0.2;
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

    // 2. Update Glowing Particles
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

    // 3. Update Dynamic PointLight Flashes
    for (const f of this.flashes) {
      if (f.life > 0) {
        f.life = Math.max(0, f.life - dt);
        f.light.intensity = f.peakIntensity * (f.life / f.maxLife);
      }
    }
  }

  // ==================== INPUT & DOM EVENTS ====================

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
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.isCharging = false;
    this.mouseDragLook = false;
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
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
    if (this.phase !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    sanctumAudio.unlock();

    if (!this.pointerLocked) {
      this.requestPointerLockSafe();
      this.mouseDragLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }

    if (e.button === 0) {
      this.triggerCastStart();
    } else if (e.button === 2) {
      this.triggerWard();
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    this.mouseDragLook = false;
    if (e.button === 0) {
      this.triggerCastRelease();
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing') {
      e.preventDefault();
    }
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
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private emitHud(): void {
    const activeRecipe = this.grimoire[this.activeSlot];
    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      hp: Math.ceil(this.playerHp),
      maxHp: this.playerMaxHp,
      mana: Math.floor(this.playerMana),
      maxMana: this.playerMaxMana,
      rivalName: this.rivalName,
      rivalHp: Math.ceil(this.rivalHp),
      rivalMaxHp: this.rivalMaxHp,
      rivalConnected: this.rivalConnected,
      playerRounds: this.playerRounds,
      rivalRounds: this.rivalRounds,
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
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);

    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
