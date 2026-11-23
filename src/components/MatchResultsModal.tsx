import React from 'react';
import {
  Award,
  Crosshair,
  Hammer,
  Home,
  RotateCcw,
  Shield,
  Trophy,
} from 'lucide-react';
import { ARENA_I18N, Language, STRINGS } from '../game/i18n';
import { HudSnapshot, PlayerMatchStats } from '../game/types';

interface MatchResultsModalProps {
  hud: HudSnapshot;
  lang: Language;
  onRematch: () => void;
  onReturnTitle: () => void;
}

export const MatchResultsModal: React.FC<MatchResultsModalProps> = ({
  hud,
  lang,
  onRematch,
  onReturnTitle,
}) => {
  const t = STRINGS[lang];
  const arenaLabels = ARENA_I18N[lang];
  const isTeams = hud.mode === 'lan' && hud.lanMode === 'teams';
  const rows: PlayerMatchStats[] = hud.matchStats;

  const totalBlocksDestroyed = rows.reduce((acc, r) => acc + r.blocksDestroyed, 0) || hud.blocksDestroyed;
  const totalParries = rows.reduce((acc, r) => acc + r.parries, 0);

  // Pick highlight awards cleanly
  const topAccuracy =
    rows.length > 0
      ? rows.reduce((best, cur) =>
          cur.shotsFired > 0 && (cur.accuracy > best.accuracy || best.shotsFired === 0) ? cur : best
        )
      : null;
  const topDestroyer =
    rows.length > 0
      ? rows.reduce((best, cur) => (cur.blocksDestroyed > best.blocksDestroyed ? cur : best))
      : null;
  const topParrier =
    rows.length > 0
      ? rows.reduce((best, cur) => (cur.parries > best.parries ? cur : best))
      : null;

  const mvpId = rows.length > 0 ? rows[0].id : null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/86 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#e4b464]/65 bg-[#141020] shadow-2xl">
        {/* Header Banner */}
        <div className="border-b border-[#d4a459]/25 bg-[#1a142a] px-5 py-4 text-center sm:px-7">
          <div className="flex items-center justify-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-[#b4a490] uppercase">
            <Trophy size={13} className="text-[#f5c778]" />
            <span>
              {t.matchResultsTitle} · {arenaLabels[hud.arenaId].name}
            </span>
          </div>

          <h2
            className={`mt-1.5 font-display text-2xl font-extrabold tracking-[0.12em] uppercase sm:text-3xl ${
              hud.matchWinner === 'player' ? 'text-[#f7cf86]' : 'text-[#fb7185]'
            }`}
          >
            {hud.matchWinnerLabel && hud.mode === 'lan'
              ? t.matchChampion.replace('{name}', hud.matchWinnerLabel)
              : hud.matchWinner === 'player'
              ? t.archmageVictorious
              : t.defeated}
          </h2>

          <div className="font-mono-num mt-1.5 text-base font-bold text-white">
            {isTeams
              ? `${t.teamSolarShort} ${hud.teamRounds[0]} — ${hud.teamRounds[1]} ${t.teamAstralShort}`
              : `${hud.playerRounds} — ${hud.rivalRounds}`}
          </div>
        </div>

        {/* Scrollable Body: Highlight Awards + Per-Player Stats Table */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {/* 3 Match Highlight Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded border border-[#38bdf8]/30 bg-[#111b2a] px-3 py-2.5 text-start">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[#7dd3fc] uppercase">
                <Crosshair size={12} />
                <span className="truncate">{t.topAccuracy}</span>
              </div>
              <div className="mt-1 truncate text-xs font-bold text-white">
                {topAccuracy && topAccuracy.shotsFired > 0
                  ? topAccuracy.isSelf
                    ? `${topAccuracy.name} (${t.you})`
                    : topAccuracy.name
                  : '—'}
              </div>
              <div className="font-mono-num text-sm font-bold text-[#38bdf8]">
                {topAccuracy && topAccuracy.shotsFired > 0 ? `${topAccuracy.accuracy}%` : '0%'}
              </div>
            </div>

            <div className="rounded border border-[#f97316]/30 bg-[#231512] px-3 py-2.5 text-start">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[#fdba74] uppercase">
                <Hammer size={12} />
                <span className="truncate">{t.topDestroyer}</span>
              </div>
              <div className="mt-1 truncate text-xs font-bold text-white">
                {topDestroyer && topDestroyer.blocksDestroyed > 0
                  ? topDestroyer.isSelf
                    ? `${topDestroyer.name} (${t.you})`
                    : topDestroyer.name
                  : '—'}
              </div>
              <div className="font-mono-num text-sm font-bold text-[#fb923c]">
                {topDestroyer ? topDestroyer.blocksDestroyed : 0}
              </div>
            </div>

            <div className="rounded border border-[#facc15]/30 bg-[#241e0d] px-3 py-2.5 text-start">
              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-[#fde047] uppercase">
                <Shield size={12} />
                <span className="truncate">{t.parryMaster}</span>
              </div>
              <div className="mt-1 truncate text-xs font-bold text-white">
                {topParrier && topParrier.parries > 0
                  ? topParrier.isSelf
                    ? `${topParrier.name} (${t.you})`
                    : topParrier.name
                  : '—'}
              </div>
              <div className="font-mono-num text-sm font-bold text-[#facc15]">
                {topParrier ? topParrier.parries : totalParries}
              </div>
            </div>
          </div>

          {/* Per-Player Stats Table */}
          <div className="mt-4 overflow-x-auto rounded border border-white/10 bg-[#100d1a]">
            <table className="w-full min-w-[500px] border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#191427] text-[10px] font-bold tracking-wider text-[#b4a490] uppercase">
                  <th className="px-3 py-2.5 text-start">{t.playerCol}</th>
                  <th className="px-2 py-2.5 text-center">{t.roundsCol}</th>
                  <th className="px-2 py-2.5 text-center">{t.killsCol}</th>
                  <th className="px-2 py-2.5 text-center">{t.accuracyCol}</th>
                  <th className="px-2 py-2.5 text-center">{t.parriesCol}</th>
                  <th className="px-2 py-2.5 text-center">{t.blocksCol}</th>
                  <th className="px-3 py-2.5 text-end">{t.damageCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {rows.map((p) => {
                  const isMvp = p.id === mvpId;
                  return (
                    <tr
                      key={p.id}
                      className={p.isSelf ? 'bg-[#211936]/90 text-white' : 'text-[#dfd2c0]'}
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="max-w-[130px] truncate font-bold text-white">
                            {p.name}
                          </span>
                          {p.isSelf && (
                            <span className="rounded bg-[#342654] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#e9d5ff] uppercase">
                              {t.you}
                            </span>
                          )}
                          {isMvp && (
                            <span className="flex items-center gap-0.5 rounded bg-[#3b2a0c] px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-[#facc15] uppercase">
                              <Award size={10} />
                              {t.mvpBadge}
                            </span>
                          )}
                          {isTeams && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                p.team === 0
                                  ? 'bg-[#3b210c] text-[#f59e0b]'
                                  : 'bg-[#0e263b] text-[#38bdf8]'
                              }`}
                            >
                              {p.team === 0 ? t.teamSolarShort : t.teamAstralShort}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="font-mono-num px-2 py-2.5 text-center font-bold text-[#f5c778]">
                        {p.roundsWon}
                      </td>
                      <td className="font-mono-num px-2 py-2.5 text-center font-semibold">
                        {p.kills}
                      </td>
                      <td className="font-mono-num px-2 py-2.5 text-center">
                        <span className="font-bold text-[#7dd3fc]">{p.accuracy}%</span>
                        <span className="ml-1 text-[10px] text-[#8d7f72]">
                          ({p.shotsHit}/{p.shotsFired})
                        </span>
                      </td>
                      <td className="font-mono-num px-2 py-2.5 text-center font-bold text-[#facc15]">
                        {p.parries}
                      </td>
                      <td className="font-mono-num px-2 py-2.5 text-center font-bold text-[#fb923c]">
                        {p.blocksDestroyed}
                      </td>
                      <td className="font-mono-num px-3 py-2.5 text-end font-semibold text-[#fca5a5]">
                        {p.damageDealt}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Arena Destruction Total Footer */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-white/8 bg-[#181326] px-3.5 py-2 text-[11px] text-[#b4a490]">
            <span>{t.totalBlocksDestroyed}</span>
            <span className="font-mono-num font-bold text-[#f5c778]">
              {totalBlocksDestroyed} / {hud.totalBlocks}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col gap-2.5 border-t border-[#d4a459]/20 bg-[#181326] px-5 py-3.5 sm:flex-row sm:px-6">
          <button
            type="button"
            onClick={onRematch}
            className="flex flex-1 items-center justify-center gap-2 rounded border border-[#f5c778] bg-[#b8471c] py-2.5 font-display text-xs font-bold tracking-[0.14em] text-white uppercase hover:bg-[#cf5323]"
          >
            <RotateCcw size={15} />
            {t.rematch}
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="flex flex-1 items-center justify-center gap-2 rounded border border-white/15 bg-[#1d172c] py-2.5 font-display text-xs font-bold tracking-[0.14em] text-[#dfd2c0] uppercase hover:text-white"
          >
            <Home size={15} />
            {t.returnToTitle}
          </button>
        </div>
      </div>
    </div>
  );
};
