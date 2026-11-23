import React, { useState } from 'react';
import { Check, RotateCcw, Sliders, Move, X, Languages } from 'lucide-react';
import {
  CLAW_PLACEMENTS,
  clonePlacements,
  COMPACT_PLACEMENTS,
  ControlSlotId,
  ControlsSettings,
  DEFAULT_CONTROLS_SETTINGS,
  DEFAULT_PLACEMENTS,
} from '../game/controlsLayout';
import { CONTROL_LABELS_I18N, GRAPHICS_I18N, Language, STRINGS } from '../game/i18n';

interface LayoutEditorOverlayProps {
  settings: ControlsSettings;
  selectedControl: ControlSlotId;
  lang: Language;
  onChangeLanguage: (lang: Language) => void;
  onChangeSettings: (next: ControlsSettings) => void;
  onSaveAndClose: () => void;
  onCancel: () => void;
}

export const LayoutEditorOverlay: React.FC<LayoutEditorOverlayProps> = ({
  settings,
  selectedControl,
  lang,
  onChangeLanguage,
  onChangeSettings,
  onSaveAndClose,
  onCancel,
}) => {
  const [tab, setTab] = useState<'buttons' | 'camera'>('buttons');
  const t = STRINGS[lang];
  const controlLabels = CONTROL_LABELS_I18N[lang];

  const currentPlacement = settings.placements[selectedControl];

  const updateSelected = (patch: Partial<typeof currentPlacement>) => {
    onChangeSettings({
      ...settings,
      placements: {
        ...settings.placements,
        [selectedControl]: {
          ...currentPlacement,
          ...patch,
        },
      },
    });
  };

  const applyPreset = (preset: 'default' | 'compact' | 'claw') => {
    const map =
      preset === 'compact'
        ? COMPACT_PLACEMENTS
        : preset === 'claw'
        ? CLAW_PLACEMENTS
        : DEFAULT_PLACEMENTS;
    onChangeSettings({
      ...settings,
      placements: clonePlacements(map),
    });
  };

  const handleResetAll = () => {
    onChangeSettings({
      ...DEFAULT_CONTROLS_SETTINGS,
      placements: clonePlacements(DEFAULT_PLACEMENTS),
    });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-50">
      {/* Subtle alignment grid lines so users can align controls symmetrically */}
      <div
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(228,180,100,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(228,180,100,0.28) 1px, transparent 1px)',
          backgroundSize: '10% 10%',
        }}
      />

      {/* Compact Top Floating Inspector Bar (leaves 80%+ of screen open for dragging!) */}
      <div className="pointer-events-auto mx-auto mt-2.5 flex w-[min(660px,96vw)] flex-col gap-2 rounded-lg border border-[#e4b464]/55 bg-[#120e1e]/95 px-3.5 py-2.5 text-[#f5ece0] shadow-2xl">
        {/* Top Row: Tabs + Save / Cancel */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('buttons')}
              className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase ${
                tab === 'buttons'
                  ? 'border-[#e4b464] bg-[#281e3f] text-[#f7e7c8]'
                  : 'border-white/15 bg-[#191329] text-[#b4a490]'
              }`}
            >
              <Move size={12} />
              {t.touchLayoutTab}
            </button>
            <button
              type="button"
              onClick={() => setTab('camera')}
              className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase ${
                tab === 'camera'
                  ? 'border-[#e4b464] bg-[#281e3f] text-[#f7e7c8]'
                  : 'border-white/15 bg-[#191329] text-[#b4a490]'
              }`}
            >
              <Sliders size={12} />
              {t.cameraHudTab}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetAll}
              className="flex items-center gap-1 rounded border border-white/15 bg-[#1a1428] px-2.5 py-1 text-[11px] font-semibold text-[#cfc1ae] hover:text-white"
            >
              <RotateCcw size={12} />
              {t.reset}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex items-center gap-1 rounded border border-white/15 bg-[#1a1428] px-2 py-1 text-[11px] font-semibold text-[#cfc1ae] hover:text-white"
              aria-label={t.cancel}
            >
              <X size={13} />
            </button>
            <button
              type="button"
              onClick={onSaveAndClose}
              className="flex items-center gap-1 rounded border border-[#f5c778] bg-[#b8471c] px-3 py-1 font-display text-[11px] font-bold tracking-wider text-white uppercase hover:bg-[#cf5323]"
            >
              <Check size={13} />
              {t.save}
            </button>
          </div>
        </div>

        {/* Tab 1: Selected Button Size, Opacity & Presets */}
        {tab === 'buttons' ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-white/10 pt-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold tracking-wider text-[#b4a490] uppercase">
                {t.selected}
              </span>
              <span className="rounded bg-[#292040] px-2 py-0.5 text-[11px] font-bold text-[#f5c778]">
                {controlLabels[selectedControl]}
              </span>
            </div>

            <div className="flex flex-1 flex-wrap items-center gap-3">
              <label className="flex min-w-[130px] flex-1 items-center gap-2 text-[11px]">
                <span className="text-[#c7b7a3]">{t.size}</span>
                <input
                  type="range"
                  min={0.6}
                  max={1.55}
                  step={0.05}
                  value={currentPlacement.scale}
                  onChange={(e) => updateSelected({ scale: Number(e.target.value) })}
                  className="w-full accent-[#e4b464]"
                />
                <span className="font-mono-num w-9 text-right text-[10px] text-white">
                  {Math.round(currentPlacement.scale * 100)}%
                </span>
              </label>

              <label className="flex min-w-[130px] flex-1 items-center gap-2 text-[11px]">
                <span className="text-[#c7b7a3]">{t.opacity}</span>
                <input
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.05}
                  value={currentPlacement.opacity}
                  onChange={(e) => updateSelected({ opacity: Number(e.target.value) })}
                  className="w-full accent-[#38bdf8]"
                />
                <span className="font-mono-num w-9 text-right text-[10px] text-white">
                  {Math.round(currentPlacement.opacity * 100)}%
                </span>
              </label>
            </div>

            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="text-[#a69684] uppercase">{t.presets}</span>
              <button
                type="button"
                onClick={() => applyPreset('default')}
                className="rounded border border-white/15 bg-[#1b152a] px-2 py-0.5 text-[#e2d6c5] hover:border-[#e4b464]"
              >
                {t.presetDefault}
              </button>
              <button
                type="button"
                onClick={() => applyPreset('compact')}
                className="rounded border border-white/15 bg-[#1b152a] px-2 py-0.5 text-[#e2d6c5] hover:border-[#e4b464]"
              >
                {t.presetCompact}
              </button>
              <button
                type="button"
                onClick={() => applyPreset('claw')}
                className="rounded border border-white/15 bg-[#1b152a] px-2 py-0.5 text-[#e2d6c5] hover:border-[#e4b464]"
              >
                {t.presetClaw}
              </button>
            </div>
          </div>
        ) : (
          /* Tab 2: Camera, View Perspective, Gyro, Haptics, Graphics Preset & Language */
          <div className="grid max-h-[60vh] gap-2 overflow-y-auto border-t border-white/10 pt-2 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded border border-white/10 bg-[#1a1428] px-2.5 py-1 text-[11px] sm:col-span-2">
              <span className="text-[#c7b7a3]">{t.cameraViewLabel}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({
                      ...settings,
                      cameraPerspective: 'first',
                    })
                  }
                  className={`rounded px-2.5 py-0.5 text-[10px] font-bold ${
                    settings.cameraPerspective === 'first'
                      ? 'bg-[#e4b464] text-[#140f1e]'
                      : 'bg-[#120e1c] text-[#bfb09d] hover:text-white'
                  }`}
                >
                  {t.firstPerson}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({
                      ...settings,
                      cameraPerspective: 'third',
                    })
                  }
                  className={`rounded px-2.5 py-0.5 text-[10px] font-bold ${
                    settings.cameraPerspective === 'third'
                      ? 'bg-[#e4b464] text-[#140f1e]'
                      : 'bg-[#120e1c] text-[#bfb09d] hover:text-white'
                  }`}
                >
                  {t.thirdPerson}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[11px]">
              <span className="w-28 shrink-0 text-[#c7b7a3]">{t.cameraSensitivity}</span>
              <input
                type="range"
                min={0.2}
                max={3.5}
                step={0.05}
                value={settings.lookSensitivity}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    lookSensitivity: Number(e.target.value),
                  })
                }
                className="w-full accent-[#e4b464]"
              />
              <span className="font-mono-num w-11 text-right text-[10px] text-white">
                {settings.lookSensitivity.toFixed(2)}x
              </span>
            </label>

            <label className="flex items-center gap-2 text-[11px]">
              <span className="w-28 shrink-0 text-[#c7b7a3]">{t.cameraDeadzone}</span>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={settings.lookDeadzone}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    lookDeadzone: Number(e.target.value),
                  })
                }
                className="w-full accent-[#f97316]"
              />
              <span className="font-mono-num w-11 text-right text-[10px] text-white">
                {Math.round(settings.lookDeadzone)} {t.pxUnit}
              </span>
            </label>

            <label className="flex items-center gap-2 text-[11px]">
              <span className="w-28 shrink-0 text-[#c7b7a3]">{t.cameraSmoothing}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.lookSmoothing}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    lookSmoothing: Number(e.target.value),
                  })
                }
                className="w-full accent-[#38bdf8]"
              />
              <span className="font-mono-num w-11 text-right text-[10px] text-white">
                {Math.round(settings.lookSmoothing * 100)}%
              </span>
            </label>

            <label className="flex items-center gap-2 text-[11px]">
              <span className="w-28 shrink-0 text-[#c7b7a3]">{t.hudSize}</span>
              <input
                type="range"
                min={0.7}
                max={1.2}
                step={0.05}
                value={settings.hudScale}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    hudScale: Number(e.target.value),
                  })
                }
                className="w-full accent-[#e4b464]"
              />
              <span className="font-mono-num w-11 text-right text-[10px] text-white">
                {Math.round(settings.hudScale * 100)}%
              </span>
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded border border-white/10 bg-[#1a1428] px-2.5 py-1.5 text-[11px]">
              <span className="text-[#c7b7a3]">{t.hapticsLabel}</span>
              <input
                type="checkbox"
                checked={settings.hapticsEnabled}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    hapticsEnabled: e.target.checked,
                  })
                }
                className="accent-[#e4b464]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded border border-white/10 bg-[#1a1428] px-2.5 py-1.5 text-[11px]">
              <span className="text-[#c7b7a3]">{t.gyroLabel}</span>
              <input
                type="checkbox"
                checked={settings.gyroEnabled}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    gyroEnabled: e.target.checked,
                  })
                }
                className="accent-[#38bdf8]"
              />
            </label>

            {settings.gyroEnabled && (
              <label className="flex items-center gap-2 text-[11px] sm:col-span-2">
                <span className="w-28 shrink-0 text-[#c7b7a3]">{t.gyroSensitivity}</span>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.05}
                  value={settings.gyroSensitivity}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      gyroSensitivity: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#38bdf8]"
                />
                <span className="font-mono-num w-11 text-right text-[10px] text-white">
                  {settings.gyroSensitivity.toFixed(2)}x
                </span>
              </label>
            )}

            <div className="flex items-center justify-between rounded border border-white/10 bg-[#1a1428] px-2.5 py-1 text-[11px] sm:col-span-2">
              <span className="text-[#c7b7a3]">{t.graphicsLabel}</span>
              <div className="flex items-center gap-1">
                {(['low', 'medium', 'high'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() =>
                      onChangeSettings({
                        ...settings,
                        graphicsQuality: q,
                      })
                    }
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      settings.graphicsQuality === q
                        ? 'bg-[#e4b464] text-[#140f1e]'
                        : 'bg-[#120e1c] text-[#bfb09d] hover:text-white'
                    }`}
                  >
                    {GRAPHICS_I18N[lang][q]}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded border border-white/10 bg-[#1a1428] px-2.5 py-1.5 text-[11px]">
              <span className="text-[#c7b7a3]">{t.invertY}</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    invertY: e.target.checked,
                  })
                }
                className="accent-[#e4b464]"
              />
            </label>

            <div className="flex items-center justify-between rounded border border-white/10 bg-[#1a1428] px-2.5 py-1 text-[11px]">
              <span className="flex items-center gap-1.5 text-[#c7b7a3]">
                <Languages size={13} className="text-[#e4b464]" />
                {t.languageLabel}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChangeLanguage('en')}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    lang === 'en'
                      ? 'bg-[#e4b464] text-[#140f1e]'
                      : 'bg-[#120e1c] text-[#bfb09d] hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLanguage('ar')}
                  className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                    lang === 'ar'
                      ? 'bg-[#e4b464] text-[#140f1e]'
                      : 'bg-[#120e1c] text-[#bfb09d] hover:text-white'
                  }`}
                >
                  عربي
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Subtle hint pill at bottom center */}
      {tab === 'buttons' && (
        <div className="pointer-events-none fixed bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#120e1c]/88 px-3 py-1 text-[10px] tracking-wider text-[#d6c2a6] uppercase">
          {t.editorHint}
        </div>
      )}
    </div>
  );
};
