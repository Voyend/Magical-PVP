import React, { useEffect } from 'react';
import { Flame, Wifi, Sparkles, Volume2, VolumeX, Sliders, Languages, Zap } from 'lucide-react';
import { ARENA_ORDER, ARENA_THEMES } from '../game/arenaLayout';
import { ARENA_I18N, Language, STRINGS } from '../game/i18n';
import { ArenaId } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  lang: Language;
  selectedArenaId: ArenaId;
  eventsEnabled: boolean;
  onSelectArena: (arenaId: ArenaId) => void;
  onToggleEvents: () => void;
  onToggleLanguage: () => void;
  onStartSolo: () => void;
  onOpenLan: () => void;
  onOpenForge: () => void;
  onOpenControls: () => void;
  touchEnabled: boolean;
  muted: boolean;
  onToggleMute: () => void;
  modalOpen: boolean;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  lang,
  selectedArenaId,
  eventsEnabled,
  onSelectArena,
  onToggleEvents,
  onToggleLanguage,
  onStartSolo,
  onOpenLan,
  onOpenForge,
  onOpenControls,
  touchEnabled,
  muted,
  onToggleMute,
  modalOpen,
}) => {
  const t = STRINGS[lang];
  const arenaLabels = ARENA_I18N[lang];
  const isAr = lang === 'ar';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStartSolo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStartSolo, modalOpen]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-9">
      {/* Subtle dark vignette edges that preserve clear view of the live 3D arena center */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(14,11,22,0.08) 0%, rgba(14,11,22,0.52) 62%, rgba(10,8,16,0.92) 100%)',
        }}
      />

      {/* Top Bar: Install App button, Language Toggle, Controls Layout & Audio control */}
      <div className="flex items-start justify-between gap-2">
        <PWAInstallButton compact lang={lang} />
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label="Switch language"
            className="flex h-10 items-center gap-1.5 rounded border border-[#d4a459]/35 bg-[#120e1c]/85 px-3 text-xs font-bold text-[#f3e3c6] transition-colors hover:border-[#f0c77c] hover:text-white"
          >
            <Languages size={15} className="text-[#38bdf8]" />
            <span>{t.languageToggle}</span>
          </button>
          <button
            type="button"
            onClick={onOpenControls}
            aria-label={t.controls}
            className="flex h-10 items-center gap-1.5 rounded border border-[#d4a459]/35 bg-[#120e1c]/85 px-3 text-xs font-semibold tracking-wider text-[#e8d5b7] uppercase transition-colors hover:border-[#f0c77c] hover:text-white"
          >
            <Sliders size={15} className="text-[#e4b464]" />
            <span>{t.controls}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? t.unmuteAudio : t.muteAudio}
            className="flex h-10 w-10 items-center justify-center rounded border border-[#d4a459]/35 bg-[#120e1c]/85 text-[#e8d5b7] transition-colors hover:border-[#f0c77c] hover:text-white"
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </div>

      {/* Center Lockup over calm negative space */}
      <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 640 165"
          className="w-[min(520px,88vw)] drop-shadow-[0_6px_22px_rgba(0,0,0,0.85)]"
          role="img"
          aria-label="Shattered Sanctum"
        >
          <defs>
            <linearGradient id="goldLeaf" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fff3d1" />
              <stop offset="52%" stopColor="#e4b464" />
              <stop offset="100%" stopColor="#9c6b2e" />
            </linearGradient>
            <linearGradient id="arcaneLine" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#d4a459" stopOpacity="0" />
              <stop offset="30%" stopColor="#e4b464" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#ff7b39" stopOpacity="1" />
              <stop offset="70%" stopColor="#e4b464" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#d4a459" stopOpacity="0" />
            </linearGradient>
          </defs>

          <g transform="translate(320 24)">
            <polygon points="0,-16 14,0 0,16 -14,0" fill="none" stroke="#e4b464" strokeWidth="1.8" />
            <polygon points="0,-9 8,0 0,9 -8,0" fill="#ff6d2e" fillOpacity="0.85" />
            <line x1="-150" y1="0" x2="-24" y2="0" stroke="url(#arcaneLine)" strokeWidth="1.4" />
            <line x1="24" y1="0" x2="150" y2="0" stroke="url(#arcaneLine)" strokeWidth="1.4" />
          </g>

          <text
            x="320"
            y="92"
            textAnchor="middle"
            fill="url(#goldLeaf)"
            fontFamily={isAr ? 'Cairo, Tahoma, Arial, sans-serif' : 'Cinzel, Georgia, serif'}
            fontWeight="800"
            fontSize={isAr ? '58' : '56'}
            letterSpacing={isAr ? '0' : '8'}
          >
            {t.appTitleUpper}
          </text>
          <text
            x="320"
            y="142"
            textAnchor="middle"
            fill="#f7efe3"
            fontFamily={isAr ? 'Cairo, Tahoma, Arial, sans-serif' : 'Cinzel, Georgia, serif'}
            fontWeight="700"
            fontSize={isAr ? '38' : '36'}
            letterSpacing={isAr ? '0' : '14'}
          >
            {t.appTitleLower}
          </text>
          <line x1="120" y1="158" x2="520" y2="158" stroke="url(#arcaneLine)" strokeWidth="1.6" />
        </svg>

        <p className="mt-2.5 text-xs font-medium tracking-[0.18em] text-[#d6c2a6] uppercase sm:text-sm">
          {t.subtitle}
        </p>

        {/* Primary & Secondary Action Cluster */}
        <div className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStartSolo}
            className="group flex items-center gap-2.5 rounded border border-[#f5c778] bg-[#b8471c] px-7 py-3 font-display text-sm font-bold tracking-[0.14em] text-[#fff8ee] uppercase shadow-[0_6px_28px_rgba(184,71,28,0.45)] transition-transform hover:scale-[1.02] hover:bg-[#cf5323] active:scale-[0.98]"
          >
            <Flame size={17} />
            {t.enterDuel}
          </button>

          <button
            type="button"
            onClick={onOpenLan}
            className="flex items-center gap-2 rounded border border-[#d4a459]/55 bg-[#161124]/92 px-5 py-3 font-display text-xs font-bold tracking-[0.12em] text-[#f3e3c6] uppercase transition-colors hover:border-[#f0c77c] hover:bg-[#221a35]"
          >
            <Wifi size={16} className="text-[#38bdf8]" />
            {t.lanArena}
          </button>

          <button
            type="button"
            onClick={onOpenForge}
            className="flex items-center gap-2 rounded border border-[#d4a459]/55 bg-[#161124]/92 px-5 py-3 font-display text-xs font-bold tracking-[0.12em] text-[#f3e3c6] uppercase transition-colors hover:border-[#f0c77c] hover:bg-[#221a35]"
          >
            <Sparkles size={16} className="text-[#eab308]" />
            {t.grimoireForge}
          </button>
        </div>

        {/* Sleek 3-Arena Live Switcher + Random Events Toggle */}
        <div className="pointer-events-auto mt-4 flex flex-wrap items-center justify-center gap-1.5 rounded border border-[#d4a459]/30 bg-[#120e1c]/88 p-1.5">
          {ARENA_ORDER.map((id) => {
            const active = selectedArenaId === id;
            const accent = ARENA_THEMES[id].accentHex;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectArena(id)}
                className={`rounded border px-3 py-1.5 text-[11px] font-bold tracking-wider uppercase transition-colors ${
                  active
                    ? 'bg-[#261d3b] text-white'
                    : 'border-transparent bg-transparent text-[#bfb09d] hover:text-white'
                }`}
                style={{
                  borderColor: active ? accent : 'transparent',
                }}
              >
                {arenaLabels[id].name}
              </button>
            );
          })}
          <div className="mx-1 h-4 w-px bg-[#d4a459]/25" />
          <button
            type="button"
            onClick={onToggleEvents}
            className={`flex items-center gap-1 rounded border px-2.5 py-1.5 text-[11px] font-bold tracking-wider uppercase transition-colors ${
              eventsEnabled
                ? 'border-[#f59e0b]/60 bg-[#2d1d10] text-[#fde68a]'
                : 'border-white/15 bg-[#181326] text-[#9b8d7d]'
            }`}
          >
            <Zap size={12} className={eventsEnabled ? 'text-[#f59e0b]' : 'text-[#7c7064]'} />
            {eventsEnabled ? t.eventsOn : t.eventsOff}
          </button>
        </div>
      </div>

      {/* Bottom single flat control-hint line */}
      <div className="flex justify-center">
        <div className="rounded border border-[#d4a459]/25 bg-[#100c18]/82 px-4 py-2 text-center text-[11px] tracking-[0.12em] text-[#c8b9a6] uppercase sm:text-xs">
          {touchEnabled ? t.touchHint : t.desktopHint}
        </div>
      </div>
    </div>
  );
};
