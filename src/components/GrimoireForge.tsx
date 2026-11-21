import React, { useState } from 'react';
import { X, RotateCcw, Hammer, ShieldAlert, Zap, Gauge } from 'lucide-react';
import {
  AUGMENT_I18N,
  Language,
  RUNE_LABELS_I18N,
  SHAPE_I18N,
  STRINGS,
} from '../game/i18n';
import { computeSpell, DEFAULT_GRIMOIRE, RUNE_ORDER } from '../game/spells';
import { RuneType, SpellAugment, SpellRecipe, SpellShape } from '../game/types';
import { RuneIcon } from './RuneIcon';

interface GrimoireForgeProps {
  lang: Language;
  grimoire: [SpellRecipe, SpellRecipe, SpellRecipe];
  onSave: (recipes: [SpellRecipe, SpellRecipe, SpellRecipe]) => void;
  onClose: () => void;
}

const SHAPES: SpellShape[] = ['orb', 'lance', 'mortar', 'nova'];
const AUGMENTS: SpellAugment[] = ['overcharge', 'swiftcast', 'siege'];

export const GrimoireForge: React.FC<GrimoireForgeProps> = ({
  lang,
  grimoire,
  onSave,
  onClose,
}) => {
  const t = STRINGS[lang];
  const runeLabels = RUNE_LABELS_I18N[lang];
  const shapeMeta = SHAPE_I18N[lang];
  const augmentMeta = AUGMENT_I18N[lang];

  const [draft, setDraft] = useState<[SpellRecipe, SpellRecipe, SpellRecipe]>([
    { ...grimoire[0] },
    { ...grimoire[1] },
    { ...grimoire[2] },
  ]);
  const [selectedSlot, setSelectedSlot] = useState<0 | 1 | 2>(0);

  const current = draft[selectedSlot];
  const computed = computeSpell(current);

  const updateSlot = (patch: Partial<SpellRecipe>) => {
    const next: [SpellRecipe, SpellRecipe, SpellRecipe] = [
      { ...draft[0] },
      { ...draft[1] },
      { ...draft[2] },
    ];
    next[selectedSlot] = { ...next[selectedSlot], ...patch };
    setDraft(next);
  };

  const handleReset = () => {
    setDraft([
      { ...DEFAULT_GRIMOIRE[0] },
      { ...DEFAULT_GRIMOIRE[1] },
      { ...DEFAULT_GRIMOIRE[2] },
    ]);
  };

  const handleConfirm = () => {
    onSave(draft);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/85 p-3 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-[#d4a459]/45 bg-[#141020] text-[#f5ece0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d4a459]/25 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Hammer size={18} className="text-[#e4b464]" />
            <h2 className="font-display text-lg font-bold tracking-[0.14em] text-[#f7e7c8] uppercase">
              {t.forgeTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#d4a459]/30 p-1.5 text-[#cbbca8] hover:border-[#f0c77c] hover:text-white"
            aria-label={t.cancel}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[220px_1fr]">
          {/* Left: 3 Quick-Cast Slots */}
          <div className="flex flex-col gap-2.5">
            <div className="text-[11px] font-semibold tracking-[0.14em] text-[#b4a490] uppercase">
              {t.loadoutSlots}
            </div>
            {draft.map((rec, idx) => {
              const sp = computeSpell(rec);
              const active = idx === selectedSlot;
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setSelectedSlot(idx as 0 | 1 | 2)}
                  className={`flex flex-col gap-1.5 rounded border p-3 text-start transition-colors ${
                    active
                      ? 'border-[#e4b464] bg-[#211936]'
                      : 'border-[#d4a459]/20 bg-[#1a1429]/80 hover:border-[#d4a459]/45'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num text-[11px] font-bold text-[#e4b464]">
                      {t.slotLabel} {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <RuneIcon rune={rec.runeA} size={16} />
                      <RuneIcon rune={rec.runeB} size={16} />
                    </div>
                  </div>
                  <div className="font-display text-sm font-bold text-[#fbf4e9]">
                    {sp.name}
                  </div>
                  <div className="text-[11px] text-[#afa08e]">
                    {shapeMeta[rec.shape].label} · {augmentMeta[rec.augment].label}
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleReset}
              className="mt-auto flex items-center justify-center gap-1.5 rounded border border-[#d4a459]/25 py-2 text-xs text-[#cbbba6] hover:border-[#d4a459]/55 hover:text-white"
            >
              <RotateCcw size={13} />
              {t.restoreDefaults}
            </button>
          </div>

          {/* Right: Crafting Workbench */}
          <div className="flex flex-col gap-4">
            {/* Live Forged Spell Preview Banner */}
            <div
              className="rounded border p-4"
              style={{
                borderColor: `${computed.primaryColor}88`,
                background: `linear-gradient(135deg, rgba(24,18,38,0.96), ${computed.primaryColor}20)`,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1 rounded border border-white/15 bg-black/35 px-2 py-1">
                    <RuneIcon rune={current.runeA} size={20} />
                    <span className="text-xs text-[#a99a8a]">+</span>
                    <RuneIcon rune={current.runeB} size={20} />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold text-white">
                      {computed.name}
                    </div>
                    <div className="text-xs text-[#d6c9b8]">
                      {lang === 'ar'
                        ? `${runeLabels[current.runeA]} + ${runeLabels[current.runeB]} · ${shapeMeta[current.shape].label}`
                        : computed.tagline}
                    </div>
                  </div>
                </div>
                <div className="font-mono-num rounded border border-[#38bdf8]/40 bg-[#0d1d2e] px-2.5 py-1 text-xs font-bold text-[#7dd3fc]">
                  {computed.manaCost} {t.manaUnit}
                </div>
              </div>

              {/* Computed Numeric Readouts */}
              <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded bg-black/35 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-[10px] tracking-wider text-[#b4a490] uppercase">
                    <Zap size={11} className="text-[#f59e0b]" /> {t.wizardDmg}
                  </div>
                  <div className="font-mono-num mt-0.5 text-base font-bold text-white">
                    {computed.damage}
                  </div>
                </div>
                <div className="rounded bg-black/35 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-[10px] tracking-wider text-[#b4a490] uppercase">
                    <ShieldAlert size={11} className="text-[#ff642e]" /> {t.stoneSiege}
                  </div>
                  <div className="font-mono-num mt-0.5 text-base font-bold text-[#ff9366]">
                    {computed.structureDamage}
                  </div>
                </div>
                <div className="rounded bg-black/35 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-[10px] tracking-wider text-[#b4a490] uppercase">
                    <Gauge size={11} className="text-[#38bdf8]" /> {t.velocity}
                  </div>
                  <div className="font-mono-num mt-0.5 text-base font-bold text-[#7dd3fc]">
                    {computed.isNova ? `${computed.blastRadius.toFixed(1)}m AoE` : `${Math.round(computed.speed)} m/s`}
                  </div>
                </div>
                <div className="rounded bg-black/35 px-2.5 py-2">
                  <div className="text-[10px] tracking-wider text-[#b4a490] uppercase">
                    {t.cooldown}
                  </div>
                  <div className="font-mono-num mt-0.5 text-base font-bold text-[#e2d6c5]">
                    {computed.cooldown.toFixed(2)}s
                  </div>
                </div>
              </div>
            </div>

            {/* Primary & Secondary Rune Selectors */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#c7b7a3] uppercase">
                  {t.leftHandRune}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RUNE_ORDER.map((r: RuneType) => {
                    const sel = current.runeA === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => updateSlot({ runeA: r })}
                        className={`flex items-center gap-2 rounded border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          sel
                            ? 'border-[#e4b464] bg-[#292040] text-white'
                            : 'border-white/10 bg-[#1a1428] text-[#bfb09d] hover:border-white/25'
                        }`}
                      >
                        <RuneIcon rune={r} size={16} />
                        {runeLabels[r]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#c7b7a3] uppercase">
                  {t.rightHandRune}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RUNE_ORDER.map((r: RuneType) => {
                    const sel = current.runeB === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => updateSlot({ runeB: r })}
                        className={`flex items-center gap-2 rounded border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          sel
                            ? 'border-[#e4b464] bg-[#292040] text-white'
                            : 'border-white/10 bg-[#1a1428] text-[#bfb09d] hover:border-white/25'
                        }`}
                      >
                        <RuneIcon rune={r} size={16} />
                        {runeLabels[r]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Delivery Shape */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#c7b7a3] uppercase">
                {t.deliveryForm}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {SHAPES.map((s) => {
                  const sel = current.shape === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => updateSlot({ shape: s })}
                      className={`rounded border p-2.5 text-start transition-colors ${
                        sel
                          ? 'border-[#e4b464] bg-[#292040]'
                          : 'border-white/10 bg-[#1a1428] hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">{shapeMeta[s].label}</div>
                      <div className="mt-0.5 text-[10px] leading-snug text-[#b4a490]">
                        {shapeMeta[s].desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Arcane Augment */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#c7b7a3] uppercase">
                {t.arcaneAugment}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {AUGMENTS.map((a) => {
                  const sel = current.augment === a;
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => updateSlot({ augment: a })}
                      className={`rounded border p-2.5 text-start transition-colors ${
                        sel
                          ? 'border-[#e4b464] bg-[#292040]'
                          : 'border-white/10 bg-[#1a1428] hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">{augmentMeta[a].label}</div>
                      <div className="mt-0.5 text-[10px] leading-snug text-[#b4a490]">
                        {augmentMeta[a].desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-[#d4a459]/25 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-white/15 px-4 py-2 text-xs font-semibold tracking-wider text-[#cfc1ae] uppercase hover:text-white"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="rounded border border-[#f5c778] bg-[#b8471c] px-5 py-2 font-display text-xs font-bold tracking-[0.14em] text-white uppercase hover:bg-[#cf5323]"
          >
            {t.inscribeGrimoire}
          </button>
        </div>
      </div>
    </div>
  );
};
