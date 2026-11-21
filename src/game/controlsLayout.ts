import { ArenaId, GraphicsQuality } from './types';

export type ControlSlotId =
  | 'joystick'
  | 'cast'
  | 'ward'
  | 'blink'
  | 'jump'
  | 'spells'
  | 'weave';

export interface ControlPlacement {
  x: number; // viewport % (4..96)
  y: number; // viewport % (8..94)
  scale: number; // 0.6..1.55
  opacity: number; // 0.3..1.0
}

export interface ControlsSettings {
  version: 1;
  placements: Record<ControlSlotId, ControlPlacement>;
  lookSensitivity: number; // 0.2..3.5 (default 1.05)
  lookDeadzone: number; // 0..24 px radial threshold (default 2)
  lookSmoothing: number; // 0..1 (0 = raw instant, 0.35 = silky responsive default)
  hudScale: number; // 0.7..1.2 (default 0.88)
  invertY: boolean;
  hapticsEnabled: boolean;
  gyroEnabled: boolean;
  gyroSensitivity: number; // 0.2..2.5 (default 1.0)
  graphicsQuality: GraphicsQuality;
  preferredArenaId: ArenaId;
}

export const CONTROL_LABELS: Record<ControlSlotId, string> = {
  joystick: 'Move Joystick',
  cast: 'Cast / Charge',
  ward: 'Parry Ward',
  blink: 'Blink Dash',
  jump: 'Jump',
  spells: 'Spell Slots',
  weave: 'Quick Weave',
};

const STORAGE_KEY = 'sanctum_controls_layout_v1';

export const DEFAULT_PLACEMENTS: Record<ControlSlotId, ControlPlacement> = {
  joystick: { x: 14, y: 74, scale: 0.95, opacity: 0.78 },
  cast: { x: 88, y: 74, scale: 1.0, opacity: 0.88 },
  ward: { x: 75, y: 79, scale: 0.92, opacity: 0.84 },
  blink: { x: 89, y: 50, scale: 0.88, opacity: 0.82 },
  jump: { x: 77, y: 57, scale: 0.86, opacity: 0.82 },
  spells: { x: 46, y: 89, scale: 0.86, opacity: 0.86 },
  weave: { x: 14, y: 47, scale: 0.82, opacity: 0.78 },
};

export const COMPACT_PLACEMENTS: Record<ControlSlotId, ControlPlacement> = {
  joystick: { x: 12, y: 78, scale: 0.8, opacity: 0.68 },
  cast: { x: 90, y: 77, scale: 0.86, opacity: 0.8 },
  ward: { x: 79, y: 82, scale: 0.78, opacity: 0.75 },
  blink: { x: 91, y: 56, scale: 0.76, opacity: 0.74 },
  jump: { x: 81, y: 63, scale: 0.74, opacity: 0.74 },
  spells: { x: 47, y: 91, scale: 0.74, opacity: 0.78 },
  weave: { x: 12, y: 54, scale: 0.72, opacity: 0.68 },
};

export const CLAW_PLACEMENTS: Record<ControlSlotId, ControlPlacement> = {
  joystick: { x: 14, y: 74, scale: 0.92, opacity: 0.75 },
  cast: { x: 15, y: 26, scale: 1.02, opacity: 0.86 },
  ward: { x: 86, y: 26, scale: 0.94, opacity: 0.84 },
  blink: { x: 89, y: 58, scale: 0.88, opacity: 0.82 },
  jump: { x: 88, y: 79, scale: 0.9, opacity: 0.84 },
  spells: { x: 50, y: 90, scale: 0.82, opacity: 0.82 },
  weave: { x: 29, y: 90, scale: 0.78, opacity: 0.76 },
};

function defaultGraphicsPreset(): GraphicsQuality {
  if (typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)) {
    return 'medium';
  }
  return 'high';
}

export const DEFAULT_CONTROLS_SETTINGS: ControlsSettings = {
  version: 1,
  placements: clonePlacements(DEFAULT_PLACEMENTS),
  lookSensitivity: 1.05,
  lookDeadzone: 2,
  lookSmoothing: 0.35,
  hudScale: 0.88,
  invertY: false,
  hapticsEnabled: true,
  gyroEnabled: false,
  gyroSensitivity: 1.0,
  graphicsQuality: defaultGraphicsPreset(),
  preferredArenaId: 'sanctum',
};

export function clonePlacements(
  src: Record<ControlSlotId, ControlPlacement>
): Record<ControlSlotId, ControlPlacement> {
  return {
    joystick: { ...src.joystick },
    cast: { ...src.cast },
    ward: { ...src.ward },
    blink: { ...src.blink },
    jump: { ...src.jump },
    spells: { ...src.spells },
    weave: { ...src.weave },
  };
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function sanitizePlacement(
  raw: Partial<ControlPlacement> | undefined,
  fallback: ControlPlacement
): ControlPlacement {
  return {
    x: clamp(typeof raw?.x === 'number' ? raw.x : fallback.x, 4, 96),
    y: clamp(typeof raw?.y === 'number' ? raw.y : fallback.y, 8, 94),
    scale: clamp(typeof raw?.scale === 'number' ? raw.scale : fallback.scale, 0.6, 1.55),
    opacity: clamp(typeof raw?.opacity === 'number' ? raw.opacity : fallback.opacity, 0.3, 1.0),
  };
}

function sanitizeGraphicsQuality(raw: unknown): GraphicsQuality {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  return defaultGraphicsPreset();
}

function sanitizeArena(raw: unknown): ArenaId {
  if (raw === 'sanctum' || raw === 'foundry' || raw === 'glacier') return raw;
  return 'sanctum';
}

export function loadControlsSettings(): ControlsSettings {
  if (typeof window === 'undefined') {
    return {
      ...DEFAULT_CONTROLS_SETTINGS,
      placements: clonePlacements(DEFAULT_PLACEMENTS),
    };
  }
  try {
    const rawStr = window.localStorage.getItem(STORAGE_KEY);
    if (!rawStr) {
      return {
        ...DEFAULT_CONTROLS_SETTINGS,
        placements: clonePlacements(DEFAULT_PLACEMENTS),
      };
    }
    const parsed = JSON.parse(rawStr) as Partial<ControlsSettings>;
    const rawPlacements = (parsed.placements ?? {}) as Partial<
      Record<ControlSlotId, Partial<ControlPlacement>>
    >;
    return {
      version: 1,
      placements: {
        joystick: sanitizePlacement(rawPlacements.joystick, DEFAULT_PLACEMENTS.joystick),
        cast: sanitizePlacement(rawPlacements.cast, DEFAULT_PLACEMENTS.cast),
        ward: sanitizePlacement(rawPlacements.ward, DEFAULT_PLACEMENTS.ward),
        blink: sanitizePlacement(rawPlacements.blink, DEFAULT_PLACEMENTS.blink),
        jump: sanitizePlacement(rawPlacements.jump, DEFAULT_PLACEMENTS.jump),
        spells: sanitizePlacement(rawPlacements.spells, DEFAULT_PLACEMENTS.spells),
        weave: sanitizePlacement(rawPlacements.weave, DEFAULT_PLACEMENTS.weave),
      },
      lookSensitivity: clamp(
        typeof parsed.lookSensitivity === 'number'
          ? parsed.lookSensitivity
          : DEFAULT_CONTROLS_SETTINGS.lookSensitivity,
        0.2,
        3.5
      ),
      lookDeadzone: clamp(
        typeof parsed.lookDeadzone === 'number'
          ? parsed.lookDeadzone
          : DEFAULT_CONTROLS_SETTINGS.lookDeadzone,
        0,
        24
      ),
      lookSmoothing: clamp(
        typeof parsed.lookSmoothing === 'number'
          ? parsed.lookSmoothing
          : DEFAULT_CONTROLS_SETTINGS.lookSmoothing,
        0,
        1
      ),
      hudScale: clamp(
        typeof parsed.hudScale === 'number'
          ? parsed.hudScale
          : DEFAULT_CONTROLS_SETTINGS.hudScale,
        0.7,
        1.2
      ),
      invertY: Boolean(parsed.invertY),
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
      gyroEnabled: Boolean(parsed.gyroEnabled),
      gyroSensitivity: clamp(
        typeof parsed.gyroSensitivity === 'number'
          ? parsed.gyroSensitivity
          : DEFAULT_CONTROLS_SETTINGS.gyroSensitivity,
        0.2,
        2.5
      ),
      graphicsQuality: sanitizeGraphicsQuality(parsed.graphicsQuality),
      preferredArenaId: sanitizeArena(parsed.preferredArenaId),
    };
  } catch {
    return {
      ...DEFAULT_CONTROLS_SETTINGS,
      placements: clonePlacements(DEFAULT_PLACEMENTS),
    };
  }
}

export function saveControlsSettings(settings: ControlsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // storage quota or private mode fallback
  }
}
