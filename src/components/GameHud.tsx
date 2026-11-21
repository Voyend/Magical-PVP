import React, { useState } from 'react';
import {
  Pause,
  Volume2,
  VolumeX,
  Smartphone,
  Sliders,
  Shield,
  Wind,
  RotateCcw,
  Home,
  Sparkles,
  Wifi,
  Copy,
  Check,
  Languages,
  Zap,
  Eye,
  ArrowLeftRight,
  Flame,
} from 'lucide-react';
import { ARENA_ORDER, ARENA_THEMES } from '../game/arenaLayout';
import { ControlsSettings } from '../game/controlsLayout';
import {
  ARENA_I18N,
  EVENT_I18N,
  Language,
  POWERUP_I18N,
  RUNE_LABELS_I18N,
  STRINGS,
} from '../game/i18n';
import { computeSpell } from '../game/spells';
import { ArenaId, HudSnapshot, LanMatchMode, SpellRecipe } from '../game/types';
import { RuneIcon } from './RuneIcon';
import { AndroidTouchOverlay } from './AndroidTouchOverlay';

interface GameHudProps {
  hud: HudSnapshot;
  grimoire: [SpellRecipe, SpellRecipe, SpellRecipe];
  controlsSettings: ControlsSettings;
  lang: Language;
  localHostAddress?: string | null;
  layoutEditorOpen: boolean;
  muted: boolean;
  touchEnabled: boolean;
  onToggleLanguage: () => void;
  onToggleMute: () => void;
  onToggleTouch: () => void;
  onOpenLayoutEditor: () => void;
  onPause: () => void;
  onResume: () => void;
  onRematch: () => void;
  onReturnTitle: () => void;
  onOpenForge: () => void;
  onUpdateLanConfig: (cfg: {
    arenaId?: ArenaId;
    lanMode?: LanMatchMode;
    eventsEnabled?: boolean;
  }) => void;
  onSwapLanTeam: () => void;
  onSelectSlot: (idx: number) => void;
  onCycleWeave: (hand: 'left' | 'right') => void;
  onTouchMove: (nx: number, ny: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onCastStart: () => void;
  onCastRelease: () => void;
  onWard: () => void;
  onBlink: () => void;
  onJump: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  grimoire,
  controlsSettings,
  lang,
  localHostAddress = null,
  layoutEditorOpen,
  muted,
  touchEnabled,
  onToggleLanguage,
  onToggleMute,
  onToggleTouch,
  onOpenLayoutEditor,
  onPause,
  onResume,
  onRematch,
  onReturnTitle,
  onOpenForge,
  onUpdateLanConfig,
  onSwapLanTeam,
  onSelectSlot,
  onCycleWeave,
  onTouchMove,
  onTouchLook,
  onCastStart,
  onCastRelease,
  onWard,
  onBlink,
  onJump,
}) => {
  const t = STRINGS[lang];
  const runeLabels = RUNE_LABELS_I18N[lang];
  const arenaLabels = ARENA_I18N[lang];
  const eventLabels = EVENT_I18N[lang];
  const powerupLabels = POWERUP_I18N[lang];
  const activeSpell = computeSpell(grimoire[hud.activeSlot]);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const shieldPct = Math.max(0, Math.min(100, (hud.shield / Math.max(1, hud.maxShield)) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100));
  const hudScale = controlsSettings.hudScale;

  const isMultiFfa = hud.mode === 'lan' && hud.lanMode === 'ffa' && hud.roster.length > 2;
  const isTeams = hud.mode === 'lan' && hud.lanMode === 'teams';
  const isSpectating = hud.mode === 'lan' && !hud.selfAlive && hud.phase === 'playing';

  const activeBuffList: Array<{ key: 'overdrive' | 'aether' | 'zephyr'; secs: number; color: string }> = [];
  if (hud.buffs.overdrive > 0.1) activeBuffList.push({ key: 'overdrive', secs: hud.buffs.overdrive, color: '#f97316' });
  if (hud.buffs.aether > 0.1) activeBuffList.push({ key: 'aether', secs: hud.buffs.aether, color: '#c084fc' });
  if (hud.buffs.zephyr > 0.1) activeBuffList.push({ key: 'zephyr', secs: hud.buffs.zephyr, color: '#34d399' });

  const handleCopyInvite = () => {
    if (!hud.roomCode) return;
    const text = localHostAddress
      ? `${localHostAddress} (${hud.roomCode})`
      : `${window.location.origin}/?room=${hud.roomCode}`;
    try {
      void navigator.clipboard.writeText(text);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // ignore
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none">
      {/* Subtle Damage Flash Border */}
      {!layoutEditorOpen && hud.damageFlash > 0.01 && (
        <div
          className="pointer-events-none fixed inset-0 border-[10px] border-rose-500/80"
          style={{
            opacity: hud.damageFlash * 0.65,
            boxShadow: 'inset 0 0 85px rgba(225, 29, 72, 0.55)',
          }}
        />
      )}

      {/* Subtle Arcane Ward Active Border */}
      {!layoutEditorOpen && hud.wardActive && (
        <div
          className="pointer-events-none fixed inset-0 border-[4px] border-[#38bdf8]/60"
          style={{
            boxShadow: 'inset 0 0 55px rgba(56, 189, 248, 0.28)',
          }}
        />
      )}

      {/* ANDROID / TOUCH CONTROLS LAYER */}
      {touchEnabled && hud.phase === 'playing' && !isSpectating && !layoutEditorOpen && (
        <AndroidTouchOverlay
          hud={hud}
          grimoire={grimoire}
          settings={controlsSettings}
          lang={lang}
          onMove={onTouchMove}
          onLook={onTouchLook}
          onCastStart={onCastStart}
          onCastRelease={onCastRelease}
          onWard={onWard}
          onBlink={onBlink}
          onJump={onJump}
          onSelectSlot={onSelectSlot}
          onCycleWeave={onCycleWeave}
        />
      )}

      {/* TOP BAR: Perimeter Scoreboard & Minimal Controls */}
      {!layoutEditorOpen && (
        <div dir="ltr" className="relative z-30 flex items-start justify-between p-2.5 sm:p-4">
          {/* Top-Left: Compact Vitals on Touch Mode, or LAN/Ruins Readout on Desktop */}
          <div
            className="flex flex-col gap-1"
            style={{
              transform: `scale(${hudScale})`,
              transformOrigin: 'top left',
            }}
          >
            {touchEnabled ? (
              <div className="flex w-36 flex-col gap-1 rounded border border-[#d4a459]/35 bg-[#120e1c]/82 px-2 py-1.5 shadow-md">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 text-[9px] font-bold tracking-wider text-[#f3c6cc] uppercase">
                    {t.hpShort}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-sm bg-[#291724]">
                    <div
                      className="h-full bg-[#e11d48] transition-[width] duration-100"
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num w-6 text-right text-[10px] font-bold text-white">
                    {hud.hp}
                  </span>
                </div>
                {hud.shield > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="w-6 text-[9px] font-bold tracking-wider text-[#a5f3fc] uppercase">
                      {t.shShort}
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#0f2938]">
                      <div
                        className="h-full bg-[#22d3ee] transition-[width] duration-100"
                        style={{ width: `${shieldPct}%` }}
                      />
                    </div>
                    <span className="font-mono-num w-6 text-right text-[10px] font-bold text-[#67e8f9]">
                      {hud.shield}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <span className="w-6 text-[9px] font-bold tracking-wider text-[#bae6fd] uppercase">
                    {t.mpShort}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-[#102336]">
                    <div
                      className="h-full bg-[#38bdf8] transition-[width] duration-75"
                      style={{ width: `${manaPct}%` }}
                    />
                  </div>
                  <span className="font-mono-num w-6 text-right text-[10px] font-bold text-[#7dd3fc]">
                    {hud.mana}
                  </span>
                </div>
                {hud.mode === 'lan' && hud.roomCode && (
                  <div className="mt-0.5 flex items-center justify-between border-t border-white/10 pt-1 text-[9px] text-[#bae6fd]">
                    <span className="flex items-center gap-1 font-mono-num font-bold tracking-wider">
                      <Wifi size={10} className="text-[#38bdf8]" />
                      {hud.roomCode}
                    </span>
                    {hud.pingMs > 0 && (
                      <span className="font-mono-num text-[#7dd3fc]/80">{hud.pingMs}ms</span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                {hud.mode === 'lan' && hud.roomCode && (
                  <div className="flex items-center gap-2 rounded border border-[#38bdf8]/45 bg-[#0f1a2a]/90 px-3 py-1 text-xs text-[#bae6fd]">
                    <Wifi size={13} className="text-[#38bdf8]" />
                    <span className="font-mono-num font-bold tracking-widest">
                      {t.roomLabel} {hud.roomCode}
                    </span>
                    <span className="rounded bg-[#1a2e45] px-1.5 py-0.5 text-[10px] font-bold text-[#e2d6c5]">
                      {arenaLabels[hud.arenaId].name}
                    </span>
                    {hud.pingMs > 0 && (
                      <span className="font-mono-num text-[10px] text-[#7dd3fc]/80">
                        {hud.pingMs}ms
                      </span>
                    )}
                  </div>
                )}
                <div className="rounded border border-[#d4a459]/30 bg-[#120e1c]/82 px-2.5 py-1 text-[11px] text-[#cfc1ae]">
                  <span className="text-[#a89886]">{t.ruinsShattered} </span>
                  <span className="font-mono-num font-bold text-[#f0c77c]">
                    {hud.blocksDestroyed}/{hud.totalBlocks}
                  </span>
                </div>
              </>
            )}

            {/* Active Power-Up Buff Timers */}
            {activeBuffList.length > 0 && (
              <div className="mt-0.5 flex flex-wrap gap-1">
                {activeBuffList.map((b) => (
                  <div
                    key={b.key}
                    className="flex items-center gap-1 rounded border bg-[#120e1c]/90 px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ borderColor: b.color }}
                  >
                    <Zap size={10} style={{ color: b.color }} />
                    <span>{powerupLabels[b.key].name}</span>
                    <span className="font-mono-num" style={{ color: b.color }}>
                      {Math.ceil(b.secs)}s
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top-Center: Adaptive Scoreboard (Solo 1v1, 2v2 Teams, or 3P/4P FFA) */}
          <div
            style={{
              transform: `scale(${hudScale})`,
              transformOrigin: 'top center',
            }}
            className="flex flex-col items-center gap-1.5"
          >
            {isTeams ? (
              <div
                className={`flex items-center rounded border border-[#d4a459]/45 bg-[#120e1c]/88 shadow-lg ${
                  touchEnabled ? 'gap-2 px-2.5 py-1' : 'gap-3 px-4 py-1.5'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-[11px] font-bold tracking-wider text-[#f59e0b] uppercase">
                    {t.teamSolarShort}
                  </span>
                  <span className="font-mono-num text-base font-bold text-[#fde68a]">
                    {hud.teamRounds[0]}
                  </span>
                </div>

                <div className="flex flex-col items-center border-x border-[#d4a459]/25 px-2.5">
                  <span className="text-[8px] font-semibold tracking-[0.14em] text-[#b4a490] uppercase">
                    {t.roundShort}
                    {hud.roundNumber} · {t.modeTeams}
                  </span>
                  <span className="font-mono-num text-[10px] font-bold text-white">
                    {hud.roster.filter((r) => r.team === 0 && r.alive).length}v
                    {hud.roster.filter((r) => r.team === 1 && r.alive).length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-base font-bold text-[#7dd3fc]">
                    {hud.teamRounds[1]}
                  </span>
                  <span className="font-display text-[11px] font-bold tracking-wider text-[#38bdf8] uppercase">
                    {t.teamAstralShort}
                  </span>
                </div>
              </div>
            ) : isMultiFfa ? (
              <div className="flex items-center gap-1.5 rounded border border-[#d4a459]/40 bg-[#120e1c]/88 px-2.5 py-1 shadow-lg">
                <span className="font-mono-num border-r border-[#d4a459]/25 pr-2 text-[10px] font-bold text-[#f5c778]">
                  {t.roundShort}
                  {hud.roundNumber}
                </span>
                {hud.roster.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] ${
                      entry.alive
                        ? entry.isSelf
                          ? 'bg-[#2a2042] text-white'
                          : 'bg-[#1a1526] text-[#e2d6c5]'
                        : 'bg-[#120e1c] text-[#6d625a] line-through'
                    }`}
                  >
                    <span className="max-w-[54px] truncate font-bold">
                      {entry.isSelf ? t.you : entry.name}
                    </span>
                    <span className="font-mono-num font-bold text-[#f5c778]">
                      {entry.roundsWon}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div
                className={`flex items-center rounded border border-[#d4a459]/40 bg-[#120e1c]/86 shadow-lg ${
                  touchEnabled ? 'gap-2 px-2.5 py-1' : 'gap-3 px-4 py-1.5'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-[11px] font-bold tracking-wider text-[#f7e7c8] uppercase">
                    {t.you}
                  </span>
                  <span
                    className={`font-mono-num font-bold text-[#f5c778] ${
                      touchEnabled ? 'text-sm' : 'text-lg'
                    }`}
                  >
                    {hud.playerRounds}
                  </span>
                </div>

                <div
                  className={`flex flex-col items-center border-x border-[#d4a459]/25 ${
                    touchEnabled ? 'px-2' : 'px-3'
                  }`}
                >
                  <span className="text-[8px] font-semibold tracking-[0.14em] text-[#b4a490] uppercase">
                    {t.roundShort}
                    {hud.roundNumber}
                  </span>
                  <span className="font-mono-num text-[11px] font-bold text-white">
                    {hud.mode === 'solo'
                      ? formatTimer(hud.roundTimer)
                      : `BO${hud.roundsToWin * 2 - 1}`}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`font-mono-num font-bold text-[#fb7185] ${
                      touchEnabled ? 'text-sm' : 'text-lg'
                    }`}
                  >
                    {hud.rivalRounds}
                  </span>
                  <span
                    className={`truncate font-display text-[11px] font-bold tracking-wider text-[#f3d1d8] uppercase ${
                      touchEnabled ? 'max-w-[70px]' : 'max-w-[110px]'
                    }`}
                  >
                    {hud.rivalName}
                  </span>
                </div>
              </div>
            )}

            {/* Active Random Arena Event Banner (Slim, non-intrusive) */}
            {hud.activeEvent && hud.phase === 'playing' && (
              <div className="flex min-w-[200px] flex-col overflow-hidden rounded border border-[#f59e0b]/70 bg-[#24140d]/92 px-3 py-1 text-center shadow-lg">
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold tracking-wider text-[#fde68a] uppercase">
                  <Flame size={11} className="text-[#f97316]" />
                  <span>{eventLabels[hud.activeEvent.kind].name}</span>
                  <span className="font-mono-num text-[#fdba74]">
                    {Math.ceil(hud.activeEvent.remaining)}s
                  </span>
                </div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full bg-[#f59e0b] transition-[width] duration-150"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, (hud.activeEvent.remaining / Math.max(1, hud.activeEvent.duration)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Top-Right: Minimal Static Action Icons */}
          <div
            className="pointer-events-auto flex items-center gap-1.5"
            style={{
              transform: `scale(${hudScale})`,
              transformOrigin: 'top right',
            }}
          >
            {isTeams && hud.phase === 'playing' && (
              <button
                type="button"
                onClick={onSwapLanTeam}
                title={t.swapTeam}
                className={`flex items-center justify-center gap-1 rounded border border-[#38bdf8]/40 bg-[#102235]/88 px-2 text-[10px] font-bold text-[#bae6fd] hover:text-white ${
                  touchEnabled ? 'h-8' : 'h-9'
                }`}
              >
                <ArrowLeftRight size={13} />
                <span className="hidden sm:inline">{t.swapTeam}</span>
              </button>
            )}
            {!touchEnabled && (
              <button
                type="button"
                onClick={onToggleTouch}
                title={t.touchOn}
                className="flex h-9 w-9 items-center justify-center rounded border border-[#d4a459]/30 bg-[#120e1c]/82 text-[#cbbca8] transition-colors hover:text-white"
                aria-label={t.touchOn}
              >
                <Smartphone size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLayoutEditor}
              title={t.customizeControls}
              className={`flex items-center justify-center rounded border border-[#d4a459]/35 bg-[#120e1c]/82 text-[#e4c99b] transition-colors hover:border-[#f0c77c] hover:text-white ${
                touchEnabled ? 'h-8 w-8' : 'h-9 w-9'
              }`}
              aria-label={t.customizeControls}
            >
              <Sliders size={touchEnabled ? 15 : 16} />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className={`flex items-center justify-center rounded border border-[#d4a459]/30 bg-[#120e1c]/82 text-[#cbbca8] hover:text-white ${
                touchEnabled ? 'h-8 w-8' : 'h-9 w-9'
              }`}
              aria-label={muted ? t.unmuteAudio : t.muteAudio}
            >
              {muted ? (
                <VolumeX size={touchEnabled ? 15 : 16} />
              ) : (
                <Volume2 size={touchEnabled ? 15 : 16} />
              )}
            </button>
            <button
              type="button"
              onClick={onPause}
              className={`flex items-center justify-center rounded border border-[#d4a459]/30 bg-[#120e1c]/82 text-[#cbbca8] hover:text-white ${
                touchEnabled ? 'h-8 w-8' : 'h-9 w-9'
              }`}
              aria-label={t.sanctumPaused}
            >
              <Pause size={touchEnabled ? 15 : 16} />
            </button>
          </div>
        </div>
      )}

      {/* Waiting for Local Wi-Fi LAN Wizards Banner */}
      {!layoutEditorOpen && hud.mode === 'lan' && !hud.rivalConnected && hud.phase === 'playing' && (
        <div className="pointer-events-auto relative z-30 mx-auto mt-1 flex w-fit flex-wrap items-center justify-center gap-2 rounded border border-[#38bdf8]/45 bg-[#0f1a2a]/92 px-3.5 py-1.5 text-center text-xs text-[#bae6fd]">
          <span>{t.waitingForFriend}</span>
          {localHostAddress && (
            <span
              className="font-mono-num rounded bg-[#152a42] px-2 py-0.5 text-[11px] font-bold text-white"
              dir="ltr"
            >
              {localHostAddress}
            </span>
          )}
          {hud.roomCode && (
            <span className="font-mono-num rounded bg-[#272042] px-2 py-0.5 text-[11px] font-bold tracking-widest text-[#f5c778]">
              {hud.roomCode}
            </span>
          )}
          <button
            type="button"
            onClick={handleCopyInvite}
            className="flex items-center gap-1 rounded border border-[#38bdf8]/55 bg-[#16304c] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1e4268]"
          >
            {copiedInvite ? <Check size={12} /> : <Copy size={12} />}
            {copiedInvite ? t.copied : t.copyInvite}
          </button>
        </div>
      )}

      {/* Spectator Mode Banner when eliminated mid-round in 3P/4P LAN */}
      {!layoutEditorOpen && isSpectating && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center rounded border border-[#38bdf8]/55 bg-[#0f1829]/92 px-5 py-2.5 text-center shadow-xl">
          <div className="flex items-center gap-2 font-display text-xs font-bold tracking-[0.16em] text-[#7dd3fc] uppercase">
            <Eye size={14} />
            {t.spectatingTitle}
          </div>
          <div className="mt-0.5 text-[11px] text-[#bfd0e0]">{t.spectatingSub}</div>
        </div>
      )}

      {/* Subtle Combat Event Feed */}
      {!layoutEditorOpen && hud.feed.length > 0 && hud.phase === 'playing' && (
        <div
          className={`pointer-events-none fixed right-3 z-25 flex flex-col items-end gap-1 ${
            touchEnabled ? 'top-12' : 'top-16 right-4'
          }`}
        >
          {hud.feed.slice(touchEnabled ? -2 : -3).map((item) => (
            <div
              key={item.id}
              className={`rounded border-r-2 bg-[#120e1c]/78 font-medium text-[#ede2d2] ${
                touchEnabled ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
              }`}
              style={{ borderRightColor: item.accent }}
            >
              {item.text}
            </div>
          ))}
        </div>
      )}

      {/* CENTER ARCANE RETICLE + CHARGE RING + HITMARKER + PARRY BANNER */}
      {!layoutEditorOpen && hud.phase === 'playing' && !isSpectating && (
        <div className="pointer-events-none fixed top-1/2 left-1/2 z-25 -translate-x-1/2 -translate-y-1/2">
          <svg width="64" height="64" viewBox="0 0 64 64" className="overflow-visible">
            {hud.chargeRatio > 0.01 && (
              <circle
                cx="32"
                cy="32"
                r="22"
                fill="none"
                stroke={activeSpell.primaryColor}
                strokeWidth="2.5"
                strokeDasharray={138.2}
                strokeDashoffset={138.2 * (1 - hud.chargeRatio)}
                transform="rotate(-90 32 32)"
              />
            )}

            <polygon
              points="32,20 44,32 32,44 20,32"
              fill="none"
              stroke={hud.wardActive ? '#38bdf8' : activeSpell.primaryColor}
              strokeOpacity="0.72"
              strokeWidth="1.4"
              transform={`scale(${1 - hud.chargeRatio * 0.22})`}
              style={{ transformOrigin: '32px 32px' }}
            />
            <circle cx="32" cy="32" r="2.2" fill="#fff8ee" />

            {hud.hitMarkerTimer > 0 && (
              <g stroke="#facc15" strokeWidth="2.2" strokeLinecap="round">
                <line x1="21" y1="21" x2="27" y2="27" />
                <line x1="43" y1="21" x2="37" y2="27" />
                <line x1="21" y1="43" x2="27" y2="37" />
                <line x1="43" y1="43" x2="37" y2="37" />
              </g>
            )}
          </svg>

          {hud.parryBannerTimer > 0 && (
            <div className="relative left-1/2 mt-2 w-max -translate-x-1/2 rounded border border-[#facc15] bg-[#2a2008]/92 px-3 py-1 font-display text-xs font-bold tracking-[0.18em] text-[#fef08a] uppercase">
              {t.perfectParryBanner}
            </div>
          )}

          {!hud.pointerLocked && !touchEnabled && (
            <div className="relative left-1/2 mt-8 w-max -translate-x-1/2 rounded border border-[#d4a459]/30 bg-[#120e1c]/82 px-2.5 py-1 text-[10px] tracking-[0.12em] text-[#d6c2a6] uppercase">
              {t.clickToLock}
            </div>
          )}
        </div>
      )}

      {/* DESKTOP BOTTOM PERIMETER HUD */}
      {!layoutEditorOpen && !touchEnabled && hud.phase === 'playing' && !isSpectating && (
        <div
          dir="ltr"
          className="fixed right-0 bottom-0 left-0 z-30 flex flex-wrap items-end justify-between gap-3 p-3 sm:p-4"
        >
          {/* Bottom-Left: Health, Shield, Mana & Defensive Skills */}
          <div
            style={{
              transform: `scale(${hudScale})`,
              transformOrigin: 'bottom left',
            }}
            className="flex flex-col gap-2 rounded border border-[#d4a459]/35 bg-[#120e1c]/88 p-3 shadow-lg"
          >
            <div className="w-44 sm:w-52">
              <div className="mb-0.5 flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase">
                <span className="text-[#f3c6cc]">{t.vitality}</span>
                <span className="font-mono-num text-white">
                  {hud.hp}/{hud.maxHp}
                  {hud.shield > 0 && (
                    <span className="ml-1.5 text-[#67e8f9]">+{hud.shield}</span>
                  )}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-sm bg-[#291724]">
                <div
                  className="h-full bg-[#e11d48] transition-[width] duration-100"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              {hud.shield > 0 && (
                <div className="mt-1 h-1.5 overflow-hidden rounded-sm bg-[#0f2938]">
                  <div
                    className="h-full bg-[#22d3ee] transition-[width] duration-100"
                    style={{ width: `${shieldPct}%` }}
                  />
                </div>
              )}
            </div>

            <div className="w-44 sm:w-52">
              <div className="mb-0.5 flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase">
                <span className="text-[#bae6fd]">{t.arcaneMana}</span>
                <span className="font-mono-num text-[#7dd3fc]">
                  {hud.mana}/{hud.maxMana}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-sm bg-[#102336]">
                <div
                  className="h-full bg-[#38bdf8] transition-[width] duration-75"
                  style={{ width: `${manaPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <div
                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[10px] font-bold uppercase ${
                  hud.wardActive
                    ? 'border-[#facc15] bg-[#36290a] text-[#fef08a]'
                    : hud.wardCooldown > 0
                    ? 'border-white/10 bg-[#1a1526] text-[#7f7367]'
                    : 'border-[#38bdf8]/50 bg-[#0f2236] text-[#bae6fd]'
                }`}
              >
                <Shield size={12} />
                <span>{t.rmbParry}</span>
                {hud.wardCooldown > 0 && (
                  <span className="font-mono-num">{hud.wardCooldown.toFixed(1)}s</span>
                )}
              </div>

              <div
                className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[10px] font-bold uppercase ${
                  hud.blinkCooldown > 0
                    ? 'border-white/10 bg-[#1a1526] text-[#7f7367]'
                    : 'border-[#c084fc]/50 bg-[#231538] text-[#e9d5ff]'
                }`}
              >
                <Wind size={12} />
                <span>{t.shiftBlink}</span>
                {hud.blinkCooldown > 0 && (
                  <span className="font-mono-num">{hud.blinkCooldown.toFixed(1)}s</span>
                )}
              </div>
            </div>
          </div>

          {/* Bottom-Right: 3 Handcrafted Spell Slots + Live Q/E Rune Weaver */}
          <div
            style={{
              transform: `scale(${hudScale})`,
              transformOrigin: 'bottom right',
            }}
            className="pointer-events-auto mx-auto flex items-end gap-2 sm:mx-0"
          >
            <div className="hidden flex-col gap-1 rounded border border-[#d4a459]/30 bg-[#120e1c]/88 p-2 md:flex">
              <div className="text-[9px] font-semibold tracking-[0.12em] text-[#b4a490] uppercase">
                {t.liveWeave}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onCycleWeave('left')}
                  className="flex items-center gap-1 rounded border border-white/15 bg-[#1d162e] px-2 py-1 text-[10px] font-bold text-[#f3e3c6] hover:border-[#e4b464]"
                >
                  <span className="font-mono-num text-[#e4b464]">Q</span>
                  <RuneIcon rune={hud.weaveRunes[0]} size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onCycleWeave('right')}
                  className="flex items-center gap-1 rounded border border-white/15 bg-[#1d162e] px-2 py-1 text-[10px] font-bold text-[#f3e3c6] hover:border-[#e4b464]"
                >
                  <span className="font-mono-num text-[#e4b464]">E</span>
                  <RuneIcon rune={hud.weaveRunes[1]} size={14} />
                </button>
              </div>
            </div>

            {grimoire.map((rec, idx) => {
              const sp = computeSpell(rec);
              const selected = idx === hud.activeSlot;
              const cd = hud.slotCooldowns[idx];
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => onSelectSlot(idx)}
                  className={`relative flex min-w-[96px] flex-col gap-1 overflow-hidden rounded border px-2.5 py-2 text-left transition-colors sm:min-w-[126px] ${
                    selected
                      ? 'border-[#f0c77c] bg-[#221938]/95 shadow-[0_0_16px_rgba(228,180,100,0.28)]'
                      : 'border-[#d4a459]/25 bg-[#120e1c]/85 hover:border-[#d4a459]/55'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-[10px] font-bold text-[#e4b464]">
                      [{idx + 1}]
                    </span>
                    <div className="flex items-center gap-0.5">
                      <RuneIcon rune={rec.runeA} size={14} />
                      <RuneIcon rune={rec.runeB} size={14} />
                    </div>
                  </div>
                  <div className="truncate font-display text-[11px] font-bold text-white">
                    {sp.name}
                  </div>
                  <div className="flex items-center justify-between text-[9px] text-[#afa08e]">
                    <span>{runeLabels[rec.runeA]}</span>
                    <span className="font-mono-num text-[#7dd3fc]">{sp.manaCost} MP</span>
                  </div>
                  {cd > 0 && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#0d0a14]/75 font-mono-num text-xs font-bold text-[#f5c778]">
                      {cd.toFixed(1)}s
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PAUSE MODAL (includes LAN Host Arena / Mode / Events & Team Swap controls) */}
      {hud.phase === 'paused' && !layoutEditorOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/82 p-4">
          <div className="max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-lg border border-[#d4a459]/45 bg-[#141020] p-5 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold tracking-[0.14em] text-[#f7e7c8] uppercase">
              {t.sanctumPaused}
            </h2>
            <p className="mt-1 text-xs text-[#b4a490]">{t.pauseSubtitle}</p>

            {/* LAN Host Arena / Mode / Events quick switcher */}
            {hud.mode === 'lan' && (
              <div className="mt-4 flex flex-col gap-2 rounded border border-[#38bdf8]/30 bg-[#10192b] p-3 text-start">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#7dd3fc]">
                  <span className="flex items-center gap-1.5">
                    <Wifi size={12} />
                    {t.roomLabel} {hud.roomCode} ({hud.roster.length}/4)
                  </span>
                  {hud.lanMode === 'teams' && (
                    <button
                      type="button"
                      onClick={onSwapLanTeam}
                      className="rounded border border-[#38bdf8]/50 bg-[#17304d] px-2 py-0.5 text-[10px] text-white"
                    >
                      {t.swapTeam}
                    </button>
                  )}
                </div>

                {hud.isHost && (
                  <>
                    <div className="grid grid-cols-3 gap-1">
                      {ARENA_ORDER.map((id) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onUpdateLanConfig({ arenaId: id })}
                          className={`rounded border px-1.5 py-1 text-[10px] font-bold ${
                            hud.arenaId === id
                              ? 'bg-[#261d3b] text-white'
                              : 'border-white/10 bg-[#141020] text-[#b4a490]'
                          }`}
                          style={{
                            borderColor: hud.arenaId === id ? ARENA_THEMES[id].accentHex : undefined,
                          }}
                        >
                          {arenaLabels[id].name}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLanConfig({
                            lanMode: hud.lanMode === 'ffa' ? 'teams' : 'ffa',
                          })
                        }
                        className="rounded border border-white/15 bg-[#1b152a] py-1 text-[10px] font-bold text-[#f3e3c6]"
                      >
                        {hud.lanMode === 'ffa' ? t.modeFfaFull : t.modeTeamsFull}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateLanConfig({ eventsEnabled: !hud.eventsEnabled })
                        }
                        className="rounded border border-white/15 bg-[#1b152a] py-1 text-[10px] font-bold text-[#fde68a]"
                      >
                        {hud.eventsEnabled ? t.eventsOn : t.eventsOff}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="rounded border border-[#f5c778] bg-[#b8471c] py-3 font-display text-xs font-bold tracking-[0.14em] text-white uppercase hover:bg-[#cf5323]"
              >
                {t.resumeDuel}
              </button>
              <button
                type="button"
                onClick={onOpenLayoutEditor}
                className="flex items-center justify-center gap-2 rounded border border-[#38bdf8]/45 bg-[#102235] py-2.5 font-display text-xs font-bold tracking-[0.12em] text-[#d6f0ff] uppercase hover:border-[#38bdf8]"
              >
                <Sliders size={15} className="text-[#38bdf8]" />
                {t.customizeControls}
              </button>
              <button
                type="button"
                onClick={onOpenForge}
                className="flex items-center justify-center gap-2 rounded border border-[#d4a459]/45 bg-[#1f1733] py-2.5 font-display text-xs font-bold tracking-[0.12em] text-[#f3e3c6] uppercase hover:border-[#f0c77c]"
              >
                <Sparkles size={15} className="text-[#eab308]" />
                {t.grimoireForge}
              </button>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onToggleTouch}
                  className="flex items-center justify-center gap-1 rounded border border-white/15 bg-[#181326] py-2 text-[10px] font-semibold tracking-wider text-[#cfc1ae] uppercase hover:text-white"
                >
                  <Smartphone size={12} />
                  {touchEnabled ? t.touchOn : t.touchOff}
                </button>
                <button
                  type="button"
                  onClick={onToggleLanguage}
                  className="flex items-center justify-center gap-1 rounded border border-white/15 bg-[#181326] py-2 text-[10px] font-bold text-[#f3e3c6] hover:text-white"
                >
                  <Languages size={12} className="text-[#38bdf8]" />
                  {t.languageToggle}
                </button>
                <button
                  type="button"
                  onClick={onReturnTitle}
                  className="flex items-center justify-center gap-1 rounded border border-white/15 bg-[#181326] py-2 text-[10px] font-semibold tracking-wider text-[#cfc1ae] uppercase hover:text-white"
                >
                  <Home size={12} />
                  {t.titleShort}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ROUND OVER BANNER */}
      {hud.phase === 'round_over' && !layoutEditorOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/45">
          <div className="rounded-lg border border-[#e4b464] bg-[#141020]/95 px-10 py-6 text-center shadow-2xl">
            <div className="text-xs font-semibold tracking-[0.18em] text-[#b4a490] uppercase">
              {t.roundComplete.replace('{n}', String(hud.roundNumber))}
            </div>
            <div
              className={`mt-1 font-display text-3xl font-bold tracking-[0.12em] uppercase ${
                hud.roundWinner === 'player' ? 'text-[#f5c778]' : 'text-[#fb7185]'
              }`}
            >
              {hud.roundWinnerLabel
                ? t.winnerBanner.replace('{name}', hud.roundWinnerLabel)
                : hud.roundWinner === 'player'
                ? t.sanctumClaimed
                : hud.roundWinner === 'rival'
                ? t.banished
                : t.stalemate}
            </div>
            <div className="font-mono-num mt-2 text-sm text-[#dfd2c0]">
              {isTeams
                ? `${t.teamSolarShort} ${hud.teamRounds[0]} — ${hud.teamRounds[1]} ${t.teamAstralShort}`
                : `${t.you} ${hud.playerRounds} — ${hud.rivalRounds} ${hud.rivalName}`}
            </div>
            <div className="mt-2 text-[11px] text-[#a59684]">{t.restoringPillars}</div>
          </div>
        </div>
      )}

      {/* MATCH OVER MODAL */}
      {hud.phase === 'match_over' && !layoutEditorOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/82 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#e4b464]/65 bg-[#141020] p-7 text-center shadow-2xl">
            <div className="text-xs font-semibold tracking-[0.2em] text-[#b4a490] uppercase">
              {hud.mode === 'lan' ? t.lanMatchComplete : t.duelComplete}
            </div>
            <h2
              className={`mt-2 font-display text-3xl font-extrabold tracking-[0.12em] uppercase ${
                hud.matchWinner === 'player' ? 'text-[#f7cf86]' : 'text-[#fb7185]'
              }`}
            >
              {hud.matchWinnerLabel && hud.mode === 'lan'
                ? t.matchChampion.replace('{name}', hud.matchWinnerLabel)
                : hud.matchWinner === 'player'
                ? t.archmageVictorious
                : t.defeated}
            </h2>
            <div className="font-mono-num mt-3 text-lg font-bold text-white">
              {isTeams
                ? `${t.teamSolarShort} ${hud.teamRounds[0]} — ${hud.teamRounds[1]} ${t.teamAstralShort}`
                : `${hud.playerRounds} — ${hud.rivalRounds}`}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 text-start">
              <div className="rounded border border-white/10 bg-[#1c162b] px-3 py-2.5">
                <div className="text-[10px] tracking-wider text-[#b4a490] uppercase">
                  {t.perfectParries}
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#facc15]">
                  {hud.parryCount}
                </div>
              </div>
              <div className="rounded border border-white/10 bg-[#1c162b] px-3 py-2.5">
                <div className="text-[10px] tracking-wider text-[#b4a490] uppercase">
                  {t.stoneShattered}
                </div>
                <div className="font-mono-num mt-0.5 text-lg font-bold text-[#ff8652]">
                  {hud.blocksDestroyed}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={onRematch}
                className="flex flex-1 items-center justify-center gap-2 rounded border border-[#f5c778] bg-[#b8471c] py-3 font-display text-xs font-bold tracking-[0.14em] text-white uppercase hover:bg-[#cf5323]"
              >
                <RotateCcw size={15} />
                {t.rematch}
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="flex flex-1 items-center justify-center gap-2 rounded border border-[#d4a459]/40 bg-[#1e1730] py-3 font-display text-xs font-bold tracking-[0.12em] text-[#f3e3c6] uppercase hover:border-[#f0c77c]"
              >
                <Home size={15} />
                {t.returnToTitle}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
