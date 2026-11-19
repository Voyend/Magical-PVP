import React, { useRef, useState } from 'react';
import { Shield, Wind, ArrowUp, Flame } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface AndroidTouchOverlayProps {
  hud: HudSnapshot;
  onMove: (nx: number, ny: number) => void;
  onLook: (dx: number, dy: number) => void;
  onCastStart: () => void;
  onCastRelease: () => void;
  onWard: () => void;
  onBlink: () => void;
  onJump: () => void;
}

export const AndroidTouchOverlay: React.FC<AndroidTouchOverlayProps> = ({
  hud,
  onMove,
  onLook,
  onCastStart,
  onCastRelease,
  onWard,
  onBlink,
  onJump,
}) => {
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyOffset, setJoyOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const maxJoyRadius = 46;

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOrigin.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };
    setJoyActive(true);
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    const dx = cx - joyOrigin.current.x;
    const dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxJoyRadius);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;
    setJoyOffset({ x: ox, y: oy });
    onMove(ox / maxJoyRadius, oy / maxJoyRadius);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setJoyActive(false);
    setJoyOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lookLast.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lookLast.current.x;
    const dy = e.clientY - lookLast.current.y;
    lookLast.current = { x: e.clientX, y: e.clientY };
    onLook(dx * 1.45, dy * 1.45);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-25 select-none">
      {/* Right-half invisible smooth drag-to-aim look pad */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="pointer-events-auto fixed top-14 right-0 bottom-0 left-[42%] touch-none"
      />

      {/* Left-Thumb Virtual Movement Joystick */}
      <div
        onPointerDown={handleJoyDown}
        onPointerMove={handleJoyMove}
        onPointerUp={handleJoyUp}
        onPointerCancel={handleJoyUp}
        className="pointer-events-auto fixed bottom-24 left-6 flex h-32 w-32 touch-none items-center justify-center rounded-full border-2 border-[#d4a459]/45 bg-[#120e1c]/55 sm:bottom-28 sm:left-8"
      >
        <div
          className="h-13 w-13 rounded-full border-2 border-[#f0c77c] bg-[#2a1f3f]/90 shadow-lg"
          style={{
            transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)`,
            opacity: joyActive ? 1 : 0.78,
          }}
        />
      </div>

      {/* Right-Thumb Ergonomic Action Arc */}
      <div className="pointer-events-none fixed right-5 bottom-24 flex flex-col items-end gap-3 sm:right-8 sm:bottom-28">
        <div className="flex items-center gap-3">
          {/* Jump */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onJump();
            }}
            className="pointer-events-auto flex h-13 w-13 touch-none items-center justify-center rounded-full border border-[#d4a459]/55 bg-[#161124]/85 text-[#f3e3c6] active:scale-95"
            aria-label="Jump"
          >
            <ArrowUp size={20} />
          </button>

          {/* Blink Dash */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onBlink();
            }}
            className={`pointer-events-auto flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border text-xs font-bold active:scale-95 ${
              hud.blinkCooldown > 0
                ? 'border-white/20 bg-[#141020]/70 text-[#8c7f72]'
                : 'border-[#c084fc] bg-[#25163a]/90 text-[#e9d5ff]'
            }`}
            aria-label="Blink Dash"
          >
            <Wind size={18} />
            {hud.blinkCooldown > 0 && (
              <span className="font-mono-num text-[10px]">
                {hud.blinkCooldown.toFixed(1)}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-3">
          {/* Parry / Arcane Ward */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onWard();
            }}
            className={`pointer-events-auto flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-2 text-[10px] font-bold uppercase active:scale-95 ${
              hud.wardActive
                ? 'border-[#facc15] bg-[#3f3112]/90 text-[#fef08a]'
                : hud.wardCooldown > 0
                ? 'border-white/20 bg-[#141020]/70 text-[#8c7f72]'
                : 'border-[#38bdf8] bg-[#10253a]/90 text-[#bae6fd]'
            }`}
            aria-label="Parry Ward"
          >
            <Shield size={20} />
            <span className="font-mono-num mt-0.5">
              {hud.wardCooldown > 0 ? hud.wardCooldown.toFixed(1) : 'PARRY'}
            </span>
          </button>

          {/* Primary Cast (Hold to Charge!) */}
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onCastStart();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onCastRelease();
            }}
            onPointerCancel={(e) => {
              e.stopPropagation();
              onCastRelease();
            }}
            className="pointer-events-auto flex h-20 w-20 touch-none flex-col items-center justify-center rounded-full border-2 border-[#f5c778] bg-[#b8471c]/92 text-white shadow-[0_4px_20px_rgba(184,71,28,0.55)] active:scale-95"
            aria-label="Cast Spell"
          >
            <Flame size={24} />
            <span className="font-display mt-0.5 text-[10px] font-bold tracking-wider uppercase">
              CAST
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
