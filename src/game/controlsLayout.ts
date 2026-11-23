import { ArenaId, CameraPerspective, GraphicsQuality } from './types';

export type ControlSlotId =
  | 'joystick'
  | 'cast'
  | 'ward'
  | 'blink'
  | 'jump'
  | 'skill1'
  | 'skill2'
  | 'spells'
  | 'weave';

export interface ControlPlacement {
  /** Horizontal center in viewport percentage (4..96) */
  x: number;
  /** Vertical center in viewport percentage (8..94) */
  y: number;
  /** Uniform scale multiplier (0.6..1.55) */
  scale: number;
  /** Opacity multiplier (0.3..1.0) */
  opacity: number;
}

export interface ControlsSettings {
  version: number;
  /** Camera look speed multiplier (0.2..3.5) */
  lookSensitivity: number;
  /** Radial finger drag deadzone in pixels (0..24) */
  lookDeadzone: number;
  /** 0 = raw instant response, 1 = silky smooth damped camera */
  lookSmoothing: number;
  /** Invert vertical camera look */
  invertY: boolean;
  /** First-person or third-person over-the-shoulder view */
  cameraPerspective: CameraPerspective;
  /** Global HUD scale (0.7..1.2) */
  hudScale: number;
  /** Native Android/browser haptic vibration feedback */
  hapticsEnabled: boolean;
  /** Device gyroscope fine aiming */
  gyroEnabled: boolean;
  /** Gyroscope sensitivity multiplier (0.2..2.5) */
  gyroSensitivity: number;
  /** Visual detail & DPR preset */
  graphicsQuality: GraphicsQuality;
  /** Last selected arena */
  preferredArenaId: ArenaId;
  placements: Record<ControlSlotId, ControlPlacement>;
}

export const CONTROL_LABELS: Record<ControlSlotId, string> = {
  joystick: 'Move Joystick',
  cast: 'Cast / Charge',
  ward: 'Parry Ward',
  blink: 'Blink Dash',
  jump: 'Jump',
  skill1: 'Starfall Volley',
  skill2: 'Runic Bulwark',
  spells: 'Spell Slots',
  weave: 'Quick Weave',
};

export const DEFAULT_PLACEMENTS: Record<ControlSlotId, ControlPlacement> = {
  joystick: { x: 13, y: 74, scale: 1.0, opacity: 0.85 },
  cast: { x: 88, y: 74, scale: 1.0, opacity: 0.92 },
  ward: { x: 76, y: 80, scale: 0.95, opacity: 0.88 },
  blink: { x: 89, y: 51, scale: 0.9, opacity: 0.85 },
  jump: { x: 77, y: 58, scale: 0.9, opacity: 0.85 },
  skill1: { x: 66, y: 69, scale: 0.86, opacity: 0.88 },
  skill2: { x: 66, y: 84, scale: 0.86, opacity: 0.88 },
  spells: { x: 46, y: 90, scale: 0.86, opacity: 0.85 },
  weave: { x: 14, y: 46, scale: 0.85, opacity: 0.8 },
};

export const COMPACT_PLACEMENTS: Record<ControlSlotId, ControlPlacement> = {
  joystick: { x: 11, y: 76, scale: 0.85, opacity: 0.78 },
  cast: { x: 90, y: 76, scale: 0.88, opacity: 0.88 },
  ward: { x: 80, y: 82, scale: 0.82, opacity: 0.82 },
  blink: { x: 91, y: 56, scale: 0.78, opacity: 0.78 },
  jump: { x: 81, y: 62, scale: 0.78, opacity: 0.78 },
  skill1: { x: 71, y: 72, scale: 0.76, opacity: 0.82 },
  skill2: { x: 71, y: 86, scale: 0.76, opacity: 0.82 },
  spells: { x: 47, y: 91, scale: 0.74, opacity: 0.78 },
  weave: { x: 11, y: 50, scale: 0.74, opacity: 0.72 },
};

export const CLAW_PLACEMENTS: Record<ControlSlotId, ControlPlacement> = {
  joystick: { x: 14, y: 75, scale: 1.0, opacity: 0.82 },
  cast: { x: 86, y: 31, scale: 1.05, opacity: 0.92 },
  ward: { x: 14, y: 30, scale: 0.95, opacity: 0.88 },
  blink: { x: 88, y: 60, scale: 0.9, opacity: 0.85 },
  jump: { x: 88, y: 79, scale: 0.92, opacity: 0.85 },
  skill1: { x: 76, y: 42, scale: 0.86, opacity: 0.88 },
  skill2: { x: 76, y: 75, scale: 0.86, opacity: 0.88 },
  spells: { x: 50, y: 90, scale: 0.84, opacity: 0.82 },
  weave: { x: 26, y: 89, scale: 0.8, opacity: 0.78 },
};

export const DEFAULT_CONTROLS_SETTINGS: ControlsSettings = {
  version: 4,
  lookSensitivity: 1.05,
  lookDeadzone: 2,
  lookSmoothing: 0.35,
  invertY: false,
  cameraPerspective: 'first',
  hudScale: 0.92,
  hapticsEnabled: true,
  gyroEnabled: false,
  gyroSensitivity: 1.0,
  graphicsQuality: 'high',
  preferredArenaId: 'sanctum',
  placements: clonePlacements(DEFAULT_PLACEMENTS),
};

const STORAGE_KEY = 'sanctum_controls_v1';

export function clonePlacements(
  src: Record<ControlSlotId, ControlPlacement>
): Record<ControlSlotId, ControlPlacement> {
  return {
    joystick: { ...src.joystick },
    cast: { ...src.cast },
    ward: { ...src.ward },
    blink: { ...src.blink },
    jump: { ...src.jump },
    skill1: { ...src.skill1 },
    skill2: { ...src.skill2 },
    spells: { ...src.spells },
    weave: { ...src.weave },
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sanitizeQuality(raw: unknown): GraphicsQuality {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  return 'high';
}

function sanitizeArena(raw: unknown): ArenaId {
  if (raw === 'foundry' || raw === 'glacier' || raw === 'sanctum') return raw;
  return 'sanctum';
}

function sanitizePerspective(raw: unknown): CameraPerspective {
  return raw === 'third' ? 'third' : 'first';
}

export function sanitizeSettings(raw: unknown): ControlsSettings {
  const base: ControlsSettings = {
    ...DEFAULT_CONTROLS_SETTINGS,
    placements: clonePlacements(DEFAULT_PLACEMENTS),
  };
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.lookSensitivity === 'number' && Number.isFinite(obj.lookSensitivity)) {
    base.lookSensitivity = clamp(obj.lookSensitivity, 0.2, 3.5);
  }
  if (typeof obj.lookDeadzone === 'number' && Number.isFinite(obj.lookDeadzone)) {
    base.lookDeadzone = clamp(obj.lookDeadzone, 0, 24);
  }
  if (typeof obj.lookSmoothing === 'number' && Number.isFinite(obj.lookSmoothing)) {
    base.lookSmoothing = clamp(obj.lookSmoothing, 0, 1);
  }
  if (typeof obj.invertY === 'boolean') {
    base.invertY = obj.invertY;
  }
  base.cameraPerspective = sanitizePerspective(obj.cameraPerspective);
  if (typeof obj.hudScale === 'number' && Number.isFinite(obj.hudScale)) {
    base.hudScale = clamp(obj.hudScale, 0.7, 1.2);
  }
  if (typeof obj.hapticsEnabled === 'boolean') {
    base.hapticsEnabled = obj.hapticsEnabled;
  }
  if (typeof obj.gyroEnabled === 'boolean') {
    base.gyroEnabled = obj.gyroEnabled;
  }
  if (typeof obj.gyroSensitivity === 'number' && Number.isFinite(obj.gyroSensitivity)) {
    base.gyroSensitivity = clamp(obj.gyroSensitivity, 0.2, 2.5);
  }
  base.graphicsQuality = sanitizeQuality(obj.graphicsQuality);
  base.preferredArenaId = sanitizeArena(obj.preferredArenaId);

  if (obj.placements && typeof obj.placements === 'object') {
    const pMap = obj.placements as Record<string, unknown>;
    (Object.keys(DEFAULT_PLACEMENTS) as ControlSlotId[]).forEach((key) => {
      const entry = pMap[key];
      if (entry && typeof entry === 'object') {
        const e = entry as Record<string, unknown>;
        const def = DEFAULT_PLACEMENTS[key];
        base.placements[key] = {
          x: typeof e.x === 'number' && Number.isFinite(e.x) ? clamp(e.x, 4, 96) : def.x,
          y: typeof e.y === 'number' && Number.isFinite(e.y) ? clamp(e.y, 8, 94) : def.y,
          scale:
            typeof e.scale === 'number' && Number.isFinite(e.scale)
              ? clamp(e.scale, 0.6, 1.55)
              : def.scale,
          opacity:
            typeof e.opacity === 'number' && Number.isFinite(e.opacity)
              ? clamp(e.opacity, 0.3, 1.0)
              : def.opacity,
        };
      }
    });
  }

  return base;
}

export function loadControlsSettings(): ControlsSettings {
  if (typeof window === 'undefined') {
    return {
      ...DEFAULT_CONTROLS_SETTINGS,
      placements: clonePlacements(DEFAULT_PLACEMENTS),
    };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return sanitizeSettings(null);
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return sanitizeSettings(null);
  }
}

export function saveControlsSettings(settings: ControlsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // Storage quota or restricted mode
  }
}
