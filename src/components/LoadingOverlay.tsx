import React from 'react';
import { Sparkles } from 'lucide-react';
import { ARENA_THEMES } from '../game/arenaLayout';
import { ARENA_I18N, Language, STRINGS } from '../game/i18n';
import { LoadingProgress, LoadingStage } from '../game/types';

interface LoadingOverlayProps {
  loading: LoadingProgress;
  lang: Language;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ loading, lang }) => {
  if (!loading.active) return null;

  const t = STRINGS[lang];
  const arenaInfo = ARENA_I18N[lang][loading.arenaId];
  const accentHex = ARENA_THEMES[loading.arenaId].accentHex;
  const pct = Math.max(0, Math.min(100, Math.round(loading.progress)));

  const stageLabelMap: Record<LoadingStage, string> = {
    init: t.loadingStageInit,
    textures: t.loadingStageTextures,
    environment: t.loadingStageEnvironment,
    arena_data: t.loadingStageArenaData,
    destructibles: t.loadingStageDestructibles,
    shaders: t.loadingStageShaders,
  };

  const titleText = loading.isInitial
    ? `${t.appTitleUpper} ${t.appTitleLower}`
    : t.loadingArena.replace('{arena}', arenaInfo.name);

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`pointer-events-auto fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-200 ${
        loading.isInitial ? 'bg-[#0e0c14]' : 'bg-[#0b0912]/80 backdrop-blur-sm'
      }`}
    >
      <div className="w-full max-w-md rounded-lg border border-[#d4a459]/45 bg-[#141020]/96 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded border bg-[#1d1630]"
              style={{ borderColor: accentHex }}
            >
              <Sparkles size={18} style={{ color: accentHex }} className="animate-pulse" />
            </div>
            <div>
              <div className="font-display text-base font-extrabold tracking-[0.12em] text-[#f7e7c8] uppercase">
                {titleText}
              </div>
              <div className="text-[11px] text-[#b8aa98]">
                {loading.isInitial ? arenaInfo.name : arenaInfo.trait}
              </div>
            </div>
          </div>
          <span
            className="font-mono-num text-lg font-bold"
            style={{ color: accentHex }}
          >
            {pct}%
          </span>
        </div>

        {/* Smooth Progress Track */}
        <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full border border-white/10 bg-[#0b0813]">
          <div
            className="h-full rounded-full transition-[width] duration-150 ease-out"
            style={{
              width: `${pct}%`,
              backgroundColor: accentHex,
              boxShadow: `0 0 14px ${accentHex}`,
            }}
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#cfc1ae]">
          <span>{stageLabelMap[loading.stage]}</span>
          <span className="font-mono-num text-[10px] tracking-wider text-[#9c8e7d] uppercase">
            {arenaInfo.name}
          </span>
        </div>
      </div>
    </div>
  );
};
