import React, { useCallback, useEffect, useRef } from 'react';
import { Shield, Wind, ArrowUp, Flame, Move, Sparkles, ShieldPlus } from 'lucide-react';
import { ControlSlotId, ControlsSettings } from '../game/controlsLayout';
import { CONTROL_LABELS_I18N, Language, STRINGS } from '../game/i18n';
import { computeSpell } from '../game/spells';
import { HudSnapshot, SpellRecipe } from '../game/types';
import { RuneIcon } from './RuneIcon';

interface AndroidTouchOverlayProps {
  hud: HudSnapshot;
  grimoire: [SpellRecipe, SpellRecipe, SpellRecipe];
  settings: ControlsSettings;
  lang: Language;
  editMode?: boolean;
  selectedControl?: ControlSlotId;
  onSelectControl?: (id: ControlSlotId) => void;
  onMoveControl?: (id: ControlSlotId, xPct: number, yPct: number) => void;
  onMove: (nx: number, ny: number) => void;
  onLook: (dx: number, dy: number) => void;
  onCastStart: () => void;
  onCastRelease: () => void;
  onWard: () => void;
  onBlink: () => void;
  onJump: () => void;
  onSkill1: () => void;
  onSkill2: () => void;
  onSelectSlot: (idx: number) => void;
  onCycleWeave: (hand: 'left' | 'right') => void;
}

export const AndroidTouchOverlay: React.FC<AndroidTouchOverlayProps> = ({
  hud,
  grimoire,
  settings,
  lang,
  editMode = false,
  selectedControl = 'cast',
  onSelectControl,
  onMoveControl,
  onMove,
  onLook,
  onCastStart,
  onCastRelease,
  onWard,
  onBlink,
  onJump,
  onSkill1,
  onSkill2,
  onSelectSlot,
  onCycleWeave,
}) => {
  const t = STRINGS[lang];
  const controlLabels = CONTROL_LABELS_I18N[lang];

  // Refs for zero-React-re-render 60/120Hz touch joystick & camera look
  const lookSurfaceRef = useRef<HTMLDivElement | null>(null);
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);

  // Strict touch ownership:
  // - claimedPointersRef tracks every pointerId that landed on a button or joystick
  // - lookPointerId tracks the SINGLE active finger controlling the camera
  const claimedPointersRef = useRef<Set<number>>(new Set());
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lookOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookEngaged = useRef<boolean>(false);
  const castPointerId = useRef<number | null>(null);

  // Edit mode drag tracking
  const dragControlRef = useRef<{
    id: ControlSlotId;
    pointerId: number;
  } | null>(null);

  // Keep latest callbacks & deadzone in refs so native DOM listeners never churn
  const onLookRef = useRef(onLook);
  const onMoveRef = useRef(onMove);
  const onCastReleaseRef = useRef(onCastRelease);
  const editModeRef = useRef(editMode);
  const deadzoneRef = useRef(settings.lookDeadzone);
  onLookRef.current = onLook;
  onMoveRef.current = onMove;
  onCastReleaseRef.current = onCastRelease;
  editModeRef.current = editMode;
  deadzoneRef.current = settings.lookDeadzone;

  const resetJoystickVisualAndInput = useCallback(() => {
    if (joyPointerId.current !== null) {
      claimedPointersRef.current.delete(joyPointerId.current);
      joyPointerId.current = null;
    }
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    onMoveRef.current(0, 0);
  }, []);

  const resetAllActiveTouches = useCallback(() => {
    resetJoystickVisualAndInput();
    lookPointerId.current = null;
    lookEngaged.current = false;
    if (castPointerId.current !== null) {
      claimedPointersRef.current.delete(castPointerId.current);
      castPointerId.current = null;
      onCastReleaseRef.current();
    }
    claimedPointersRef.current.clear();
  }, [resetJoystickVisualAndInput]);

  // Mark a touch landing on any UI control button as consumed so camera look ignores it completely
  const claimButtonPointer = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.preventDefault();
    claimedPointersRef.current.add(e.pointerId);
    // If this pointer somehow matched lookPointerId, drop camera control immediately
    if (lookPointerId.current === e.pointerId) {
      lookPointerId.current = null;
      lookEngaged.current = false;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
  };

  const releaseButtonPointer = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    claimedPointersRef.current.delete(e.pointerId);
  };

  // Global safety net: release leaked pointers on window pointerup/cancel/blur/visibilitychange
  // and always clear movement when the overlay unmounts (e.g. round end / spectator / pause)
  useEffect(() => {
    const handleGlobalUp = (e: PointerEvent) => {
      claimedPointersRef.current.delete(e.pointerId);
      if (joyPointerId.current === e.pointerId) {
        resetJoystickVisualAndInput();
      }
      if (lookPointerId.current === e.pointerId) {
        lookPointerId.current = null;
        lookEngaged.current = false;
      }
      if (castPointerId.current === e.pointerId) {
        castPointerId.current = null;
        onCastReleaseRef.current();
      }
    };

    const handleBlurOrHide = () => {
      resetAllActiveTouches();
    };

    const handleVisibility = () => {
      if (document.hidden) {
        resetAllActiveTouches();
      }
    };

    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalUp);
    window.addEventListener('blur', handleBlurOrHide);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalUp);
      window.removeEventListener('blur', handleBlurOrHide);
      document.removeEventListener('visibilitychange', handleVisibility);
      resetAllActiveTouches();
    };
  }, [resetAllActiveTouches, resetJoystickVisualAndInput]);

  // Reset joystick & touches whenever round changes, phase leaves 'playing', player dies, or edit mode toggles
  useEffect(() => {
    resetAllActiveTouches();
  }, [editMode, hud.phase, hud.roundNumber, hud.selfAlive, resetAllActiveTouches]);

  // Native PointerEvents on look surface with single-finger touch index + claimed-pointer exclusion
  useEffect(() => {
    const el = lookSurfaceRef.current;
    if (!el) return;

    const handleDown = (e: PointerEvent) => {
      if (editModeRef.current) return;
      // Only accept direct touches on the empty look area (never bubbled from buttons)
      if (e.target !== el) return;
      // Never hijack a finger that landed on a button or the joystick
      if (claimedPointersRef.current.has(e.pointerId)) return;
      // Enforce single-finger camera control: ignore secondary fingers while one controls camera
      if (lookPointerId.current !== null) return;

      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      lookPointerId.current = e.pointerId;
      lookOrigin.current = { x: e.clientX, y: e.clientY };
      lookLast.current = { x: e.clientX, y: e.clientY };
      lookEngaged.current = deadzoneRef.current <= 0;
    };

    const handleMove = (e: PointerEvent) => {
      if (editModeRef.current) return;
      if (lookPointerId.current !== e.pointerId) return;
      if (claimedPointersRef.current.has(e.pointerId)) return;

      const events =
        typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [e];
      const list = events.length > 0 ? events : [e];
      const dz = deadzoneRef.current;

      let totalDx = 0;
      let totalDy = 0;
      for (let i = 0; i < list.length; i++) {
        const pt = list[i];
        if (!lookEngaged.current) {
          const distFromOrigin = Math.hypot(
            pt.clientX - lookOrigin.current.x,
            pt.clientY - lookOrigin.current.y
          );
          if (distFromOrigin < dz) {
            continue;
          }
          // Crossed radial deadzone: engage smoothly from this point without jumping
          lookEngaged.current = true;
          lookLast.current = { x: pt.clientX, y: pt.clientY };
          continue;
        }
        totalDx += pt.clientX - lookLast.current.x;
        totalDy += pt.clientY - lookLast.current.y;
        lookLast.current.x = pt.clientX;
        lookLast.current.y = pt.clientY;
      }

      if (totalDx !== 0 || totalDy !== 0) {
        onLookRef.current(totalDx, totalDy);
      }
    };

    const handleUp = (e: PointerEvent) => {
      if (lookPointerId.current !== e.pointerId) return;
      lookPointerId.current = null;
      lookEngaged.current = false;
    };

    el.addEventListener('pointerdown', handleDown);
    el.addEventListener('pointermove', handleMove);
    el.addEventListener('pointerup', handleUp);
    el.addEventListener('pointercancel', handleUp);
    el.addEventListener('lostpointercapture', handleUp);

    return () => {
      el.removeEventListener('pointerdown', handleDown);
      el.removeEventListener('pointermove', handleMove);
      el.removeEventListener('pointerup', handleUp);
      el.removeEventListener('pointercancel', handleUp);
      el.removeEventListener('lostpointercapture', handleUp);
    };
  }, [editMode]);

  // Native PointerEvents on movement joystick (updates knob DOM transform directly, zero React re-renders)
  useEffect(() => {
    const base = joyBaseRef.current;
    if (!base) return;
    const maxRadius = 42;

    const updateKnob = (clientX: number, clientY: number) => {
      const dx = clientX - joyOrigin.current.x;
      const dy = clientY - joyOrigin.current.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadius);
      const angle = Math.atan2(dy, dx);
      const ox = Math.cos(angle) * clamped;
      const oy = Math.sin(angle) * clamped;
      if (joyKnobRef.current) {
        joyKnobRef.current.style.transform = `translate3d(${ox}px, ${oy}px, 0)`;
      }
      const norm = clamped / maxRadius;
      if (norm < 0.1) {
        onMoveRef.current(0, 0);
      } else {
        onMoveRef.current(ox / maxRadius, oy / maxRadius);
      }
    };

    const handleDown = (e: PointerEvent) => {
      if (editModeRef.current) return;
      e.stopPropagation();
      e.preventDefault();
      claimedPointersRef.current.add(e.pointerId);
      if (joyPointerId.current !== null) return;
      try {
        base.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      joyPointerId.current = e.pointerId;
      const rect = base.getBoundingClientRect();
      joyOrigin.current = {
        x: rect.left + rect.width * 0.5,
        y: rect.top + rect.height * 0.5,
      };
      updateKnob(e.clientX, e.clientY);
    };

    const handleMove = (e: PointerEvent) => {
      if (editModeRef.current) return;
      if (joyPointerId.current !== e.pointerId) return;
      e.stopPropagation();
      updateKnob(e.clientX, e.clientY);
    };

    const handleUp = (e: PointerEvent) => {
      claimedPointersRef.current.delete(e.pointerId);
      if (joyPointerId.current !== e.pointerId) return;
      e.stopPropagation();
      resetJoystickVisualAndInput();
    };

    base.addEventListener('pointerdown', handleDown);
    base.addEventListener('pointermove', handleMove);
    base.addEventListener('pointerup', handleUp);
    base.addEventListener('pointercancel', handleUp);
    base.addEventListener('lostpointercapture', handleUp);

    return () => {
      base.removeEventListener('pointerdown', handleDown);
      base.removeEventListener('pointermove', handleMove);
      base.removeEventListener('pointerup', handleUp);
      base.removeEventListener('pointercancel', handleUp);
      base.removeEventListener('lostpointercapture', handleUp);
    };
  }, [resetJoystickVisualAndInput]);

  const startEditDrag = (id: ControlSlotId, e: React.PointerEvent<HTMLElement>) => {
    if (!editMode) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragControlRef.current = { id, pointerId: e.pointerId };
    onSelectControl?.(id);
  };

  const moveEditDrag = (id: ControlSlotId, e: React.PointerEvent<HTMLElement>) => {
    if (!editMode) return;
    const d = dragControlRef.current;
    if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const xPct = Math.max(4, Math.min(96, (e.clientX / w) * 100));
    const yPct = Math.max(8, Math.min(94, (e.clientY / h) * 100));
    onMoveControl?.(id, Math.round(xPct * 10) / 10, Math.round(yPct * 10) / 10);
  };

  const endEditDrag = (id: ControlSlotId, e: React.PointerEvent<HTMLElement>) => {
    const d = dragControlRef.current;
    if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
    dragControlRef.current = null;
  };

  const wrapStyle = (id: ControlSlotId): React.CSSProperties => {
    const p = settings.placements[id];
    return {
      left: `${p.x}%`,
      top: `${p.y}%`,
      transform: `translate(-50%, -50%) scale(${p.scale})`,
      opacity: editMode ? Math.max(0.55, p.opacity) : p.opacity,
    };
  };

  const editRingClass = (id: ControlSlotId) => {
    if (!editMode) return '';
    return selectedControl === id
      ? 'ring-2 ring-[#f5c778] ring-offset-2 ring-offset-[#0e0c14]/70 cursor-grab active:cursor-grabbing'
      : 'ring-1 ring-dashed ring-white/45 cursor-grab active:cursor-grabbing';
  };

  const renderEditTag = (id: ControlSlotId) => {
    if (!editMode) return null;
    const isSel = selectedControl === id;
    return (
      <div
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className={`pointer-events-none absolute -top-5 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase ${
          isSel ? 'bg-[#e4b464] text-[#140f1e]' : 'bg-[#141020]/90 text-[#e7dccb]'
        }`}
      >
        <Move size={9} />
        {controlLabels[id]}
      </div>
    );
  };

  return (
    <div
      dir="ltr"
      className={`pointer-events-none fixed inset-0 select-none ${
        editMode ? 'z-40' : 'z-20'
      }`}
    >
      {/* Full-viewport single-finger drag-to-aim look surface behind controls */}
      {!editMode && (
        <div
          ref={lookSurfaceRef}
          className="pointer-events-auto fixed inset-0 touch-none"
        />
      )}

      {/* 1. MOVEMENT JOYSTICK */}
      <div
        ref={joyBaseRef}
        style={wrapStyle('joystick')}
        onPointerDown={(e) => startEditDrag('joystick', e)}
        onPointerMove={(e) => moveEditDrag('joystick', e)}
        onPointerUp={(e) => endEditDrag('joystick', e)}
        onPointerCancel={(e) => endEditDrag('joystick', e)}
        className={`pointer-events-auto fixed flex h-28 w-28 touch-none items-center justify-center rounded-full border-2 border-[#d4a459]/45 bg-[#120e1c]/50 ${editRingClass('joystick')}`}
      >
        {renderEditTag('joystick')}
        <div
          ref={joyKnobRef}
          className="pointer-events-none h-12 w-12 rounded-full border-2 border-[#f0c77c] bg-[#2a1f3f]/90 shadow-lg will-change-transform"
        />
      </div>

      {/* 2. CAST / CHARGE BUTTON (consumes touch strictly — dragging while holding never moves camera) */}
      <button
        type="button"
        style={wrapStyle('cast')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('cast', e);
            return;
          }
          claimButtonPointer(e);
          if (castPointerId.current !== null) return;
          castPointerId.current = e.pointerId;
          onCastStart();
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('cast', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('cast', e);
            return;
          }
          releaseButtonPointer(e);
          if (castPointerId.current !== e.pointerId) return;
          castPointerId.current = null;
          onCastRelease();
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('cast', e);
            return;
          }
          releaseButtonPointer(e);
          if (castPointerId.current !== e.pointerId) return;
          castPointerId.current = null;
          onCastRelease();
        }}
        onLostPointerCapture={(e) => {
          if (editMode) return;
          releaseButtonPointer(e);
          if (castPointerId.current !== e.pointerId) return;
          castPointerId.current = null;
          onCastRelease();
        }}
        className={`pointer-events-auto fixed flex h-[74px] w-[74px] touch-none flex-col items-center justify-center rounded-full border-2 border-[#f5c778] bg-[#b8471c]/90 text-white shadow-[0_4px_18px_rgba(184,71,28,0.5)] ${editRingClass('cast')}`}
        aria-label={controlLabels.cast}
      >
        {renderEditTag('cast')}
        <Flame size={23} className="pointer-events-none" />
        <span className="pointer-events-none font-display mt-0.5 text-[9px] font-bold tracking-wider uppercase">
          {t.castLabel}
        </span>
      </button>

      {/* 3. PARRY / ARCANE WARD BUTTON */}
      <button
        type="button"
        style={wrapStyle('ward')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('ward', e);
            return;
          }
          claimButtonPointer(e);
          onWard();
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('ward', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('ward', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('ward', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onLostPointerCapture={(e) => {
          if (!editMode) releaseButtonPointer(e);
        }}
        className={`pointer-events-auto fixed flex h-[60px] w-[60px] touch-none flex-col items-center justify-center rounded-full border-2 text-[9px] font-bold uppercase ${
          hud.wardActive
            ? 'border-[#facc15] bg-[#3f3112]/90 text-[#fef08a]'
            : hud.wardCooldown > 0
            ? 'border-white/20 bg-[#141020]/70 text-[#8c7f72]'
            : 'border-[#38bdf8] bg-[#10253a]/90 text-[#bae6fd]'
        } ${editRingClass('ward')}`}
        aria-label={controlLabels.ward}
      >
        {renderEditTag('ward')}
        <Shield size={18} className="pointer-events-none" />
        <span className="pointer-events-none font-mono-num mt-0.5">
          {hud.wardCooldown > 0 ? hud.wardCooldown.toFixed(1) : t.parryLabel}
        </span>
      </button>

      {/* 4. BLINK DASH BUTTON */}
      <button
        type="button"
        style={wrapStyle('blink')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('blink', e);
            return;
          }
          claimButtonPointer(e);
          onBlink();
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('blink', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('blink', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('blink', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onLostPointerCapture={(e) => {
          if (!editMode) releaseButtonPointer(e);
        }}
        className={`pointer-events-auto fixed flex h-[54px] w-[54px] touch-none flex-col items-center justify-center rounded-full border text-[9px] font-bold ${
          hud.blinkCooldown > 0
            ? 'border-white/20 bg-[#141020]/70 text-[#8c7f72]'
            : 'border-[#c084fc] bg-[#25163a]/90 text-[#e9d5ff]'
        } ${editRingClass('blink')}`}
        aria-label={controlLabels.blink}
      >
        {renderEditTag('blink')}
        <Wind size={17} className="pointer-events-none" />
        {hud.blinkCooldown > 0 && (
          <span className="pointer-events-none font-mono-num text-[9px]">
            {hud.blinkCooldown.toFixed(1)}
          </span>
        )}
      </button>

      {/* 5. JUMP BUTTON */}
      <button
        type="button"
        style={wrapStyle('jump')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('jump', e);
            return;
          }
          claimButtonPointer(e);
          onJump();
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('jump', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('jump', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('jump', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onLostPointerCapture={(e) => {
          if (!editMode) releaseButtonPointer(e);
        }}
        className={`pointer-events-auto fixed flex h-[52px] w-[52px] touch-none items-center justify-center rounded-full border border-[#d4a459]/55 bg-[#161124]/85 text-[#f3e3c6] ${editRingClass('jump')}`}
        aria-label={controlLabels.jump}
      >
        {renderEditTag('jump')}
        <ArrowUp size={19} className="pointer-events-none" />
      </button>

      {/* 5B. SKILL 1 — STARFALL VOLLEY BUTTON */}
      <button
        type="button"
        style={wrapStyle('skill1')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('skill1', e);
            return;
          }
          claimButtonPointer(e);
          onSkill1();
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('skill1', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('skill1', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('skill1', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onLostPointerCapture={(e) => {
          if (!editMode) releaseButtonPointer(e);
        }}
        className={`pointer-events-auto fixed flex h-[54px] w-[54px] touch-none flex-col items-center justify-center rounded-full border-2 text-[8px] font-bold uppercase ${
          hud.skill1Cooldown > 0
            ? 'border-white/20 bg-[#141020]/70 text-[#8c7f72]'
            : 'border-[#f59e0b] bg-[#2f1d0b]/90 text-[#fde68a]'
        } ${editRingClass('skill1')}`}
        aria-label={controlLabels.skill1}
      >
        {renderEditTag('skill1')}
        <Sparkles size={16} className="pointer-events-none" />
        <span className="pointer-events-none font-mono-num mt-0.5">
          {hud.skill1Cooldown > 0 ? hud.skill1Cooldown.toFixed(1) : t.skill1Short}
        </span>
      </button>

      {/* 5C. SKILL 2 — RUNIC BULWARK BUTTON */}
      <button
        type="button"
        style={wrapStyle('skill2')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('skill2', e);
            return;
          }
          claimButtonPointer(e);
          onSkill2();
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('skill2', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('skill2', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('skill2', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onLostPointerCapture={(e) => {
          if (!editMode) releaseButtonPointer(e);
        }}
        className={`pointer-events-auto fixed flex h-[54px] w-[54px] touch-none flex-col items-center justify-center rounded-full border-2 text-[8px] font-bold uppercase ${
          hud.skill2Cooldown > 0
            ? 'border-white/20 bg-[#141020]/70 text-[#8c7f72]'
            : 'border-[#22d3ee] bg-[#0c2736]/90 text-[#a5f3fc]'
        } ${editRingClass('skill2')}`}
        aria-label={controlLabels.skill2}
      >
        {renderEditTag('skill2')}
        <ShieldPlus size={16} className="pointer-events-none" />
        <span className="pointer-events-none font-mono-num mt-0.5">
          {hud.skill2Cooldown > 0 ? hud.skill2Cooldown.toFixed(1) : t.skill2Short}
        </span>
      </button>

      {/* 6. COMPACT MOVABLE 3-SPELL QUICK BAR */}
      <div
        style={wrapStyle('spells')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('spells', e);
            return;
          }
          claimButtonPointer(e);
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('spells', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('spells', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('spells', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onLostPointerCapture={(e) => {
          if (!editMode) releaseButtonPointer(e);
        }}
        className={`pointer-events-auto fixed flex touch-none items-center gap-1.5 rounded-md border border-[#d4a459]/35 bg-[#120e1c]/82 p-1.5 ${editRingClass('spells')}`}
      >
        {renderEditTag('spells')}
        {grimoire.map((rec, idx) => {
          const sp = computeSpell(rec);
          const selected = idx === hud.activeSlot;
          const cd = hud.slotCooldowns[idx];
          return (
            <button
              key={rec.id}
              type="button"
              onPointerDown={(e) => {
                if (editMode) return;
                claimButtonPointer(e);
                onSelectSlot(idx);
              }}
              onPointerMove={(e) => {
                if (!editMode) e.stopPropagation();
              }}
              onPointerUp={(e) => {
                if (!editMode) releaseButtonPointer(e);
              }}
              onPointerCancel={(e) => {
                if (!editMode) releaseButtonPointer(e);
              }}
              onLostPointerCapture={(e) => {
                if (!editMode) releaseButtonPointer(e);
              }}
              className={`relative flex h-12 w-16 touch-none flex-col items-center justify-center overflow-hidden rounded border px-1 text-center ${
                selected
                  ? 'border-[#f0c77c] bg-[#241b3b]'
                  : 'border-white/15 bg-[#181326]/90'
              }`}
            >
              <div className="pointer-events-none flex items-center gap-0.5">
                <RuneIcon rune={rec.runeA} size={13} />
                <RuneIcon rune={rec.runeB} size={13} />
              </div>
              <span className="pointer-events-none mt-0.5 w-full truncate text-[9px] font-bold text-[#f4eadc]">
                {sp.name.split(' ')[0]}
              </span>
              {cd > 0 && !editMode && (
                <div className="pointer-events-none font-mono-num absolute inset-0 flex items-center justify-center bg-[#0d0a14]/78 text-[10px] font-bold text-[#f5c778]">
                  {cd.toFixed(1)}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* 7. COMPACT MOVABLE RUNE WEAVER PILL */}
      <div
        style={wrapStyle('weave')}
        onPointerDown={(e) => {
          if (editMode) {
            startEditDrag('weave', e);
            return;
          }
          claimButtonPointer(e);
        }}
        onPointerMove={(e) => {
          if (editMode) {
            moveEditDrag('weave', e);
            return;
          }
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          if (editMode) {
            endEditDrag('weave', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onPointerCancel={(e) => {
          if (editMode) {
            endEditDrag('weave', e);
            return;
          }
          releaseButtonPointer(e);
        }}
        onLostPointerCapture={(e) => {
          if (!editMode) releaseButtonPointer(e);
        }}
        className={`pointer-events-auto fixed flex touch-none items-center gap-1 rounded-md border border-[#d4a459]/35 bg-[#120e1c]/82 p-1 ${editRingClass('weave')}`}
      >
        {renderEditTag('weave')}
        <button
          type="button"
          onPointerDown={(e) => {
            if (editMode) return;
            claimButtonPointer(e);
            onCycleWeave('left');
          }}
          onPointerMove={(e) => {
            if (!editMode) e.stopPropagation();
          }}
          onPointerUp={(e) => {
            if (!editMode) releaseButtonPointer(e);
          }}
          onPointerCancel={(e) => {
            if (!editMode) releaseButtonPointer(e);
          }}
          onLostPointerCapture={(e) => {
            if (!editMode) releaseButtonPointer(e);
          }}
          className="flex h-9 w-9 touch-none items-center justify-center rounded border border-white/15 bg-[#1d162e]"
          aria-label="Cycle left hand rune"
        >
          <RuneIcon rune={hud.weaveRunes[0]} size={16} />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            if (editMode) return;
            claimButtonPointer(e);
            onCycleWeave('right');
          }}
          onPointerMove={(e) => {
            if (!editMode) e.stopPropagation();
          }}
          onPointerUp={(e) => {
            if (!editMode) releaseButtonPointer(e);
          }}
          onPointerCancel={(e) => {
            if (!editMode) releaseButtonPointer(e);
          }}
          onLostPointerCapture={(e) => {
            if (!editMode) releaseButtonPointer(e);
          }}
          className="flex h-9 w-9 touch-none items-center justify-center rounded border border-white/15 bg-[#1d162e]"
          aria-label="Cycle right hand rune"
        >
          <RuneIcon rune={hud.weaveRunes[1]} size={16} />
        </button>
      </div>
    </div>
  );
};
