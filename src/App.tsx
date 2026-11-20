/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { sanctumAudio } from './game/audio';
import {
  clonePlacements,
  ControlSlotId,
  ControlsSettings,
  loadControlsSettings,
  saveControlsSettings,
} from './game/controlsLayout';
import { SanctumEngine } from './game/engine';
import { isNativeAndroidApp } from './game/serverConfig';
import { DEFAULT_GRIMOIRE } from './game/spells';
import { HudSnapshot, SpellRecipe } from './game/types';
import { AndroidTouchOverlay } from './components/AndroidTouchOverlay';
import { GameHud } from './components/GameHud';
import { GrimoireForge } from './components/GrimoireForge';
import { LanLobbyModal } from './components/LanLobbyModal';
import { LayoutEditorOverlay } from './components/LayoutEditorOverlay';
import { OfflineIndicator } from './components/PWAInstallButton';
import { TitleScreen } from './components/TitleScreen';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'solo',
  hp: 100,
  maxHp: 100,
  mana: 100,
  maxMana: 100,
  rivalName: 'Archmage Valen',
  rivalHp: 100,
  rivalMaxHp: 100,
  rivalConnected: true,
  playerRounds: 0,
  rivalRounds: 0,
  roundNumber: 1,
  roundsToWin: 3,
  roundTimer: 120,
  activeSlot: 0,
  chargeRatio: 0,
  wardActive: false,
  wardCooldown: 0,
  wardMaxCooldown: 2,
  blinkCooldown: 0,
  blinkMaxCooldown: 2.5,
  slotCooldowns: [0, 0, 0],
  slotMaxCooldowns: [1, 1, 1],
  weaveRunes: [DEFAULT_GRIMOIRE[0].runeA, DEFAULT_GRIMOIRE[0].runeB],
  pointerLocked: false,
  blocksDestroyed: 0,
  totalBlocks: 36,
  parryCount: 0,
  hitMarkerTimer: 0,
  parryBannerTimer: 0,
  damageFlash: 0,
  roundWinner: null,
  matchWinner: null,
  roomCode: null,
  pingMs: 0,
  feed: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SanctumEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [grimoire, setGrimoire] = useState<[SpellRecipe, SpellRecipe, SpellRecipe]>([
    { ...DEFAULT_GRIMOIRE[0] },
    { ...DEFAULT_GRIMOIRE[1] },
    { ...DEFAULT_GRIMOIRE[2] },
  ]);
  const [controlsSettings, setControlsSettings] = useState<ControlsSettings>(() =>
    loadControlsSettings()
  );
  const [layoutEditorOpen, setLayoutEditorOpen] = useState(false);
  const [draftSettings, setDraftSettings] = useState<ControlsSettings>(() =>
    loadControlsSettings()
  );
  const [selectedControl, setSelectedControl] = useState<ControlSlotId>('cast');
  const resumeAfterLayoutRef = useRef(false);

  const [forgeOpen, setForgeOpen] = useState(false);
  const [initialRoomCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });
  const [lanOpen, setLanOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('room'));
  });
  const [lanError, setLanError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isNativeAndroidApp() || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  const controlsSettingsRef = useRef(controlsSettings);
  controlsSettingsRef.current = controlsSettings;

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new SanctumEngine(mountEl, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGrimoireChange: (recipes) => {
        setGrimoire([{ ...recipes[0] }, { ...recipes[1] }, { ...recipes[2] }]);
      },
      onLanStatus: (status) => {
        if (status.error) {
          setLanError(status.error);
        } else if (status.connected) {
          setLanError(null);
          setLanOpen(false);
        }
      },
    });
    const initialCfg = controlsSettingsRef.current;
    engine.setCameraSettings({
      sensitivity: initialCfg.lookSensitivity,
      smoothing: initialCfg.lookSmoothing,
      invertY: initialCfg.invertY,
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Push live camera sensitivity, smoothing & invertY changes to the 3D engine
  useEffect(() => {
    const active = layoutEditorOpen ? draftSettings : controlsSettings;
    engineRef.current?.setCameraSettings({
      sensitivity: active.lookSensitivity,
      smoothing: active.lookSmoothing,
      invertY: active.invertY,
    });
  }, [controlsSettings, draftSettings, layoutEditorOpen]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sanctumAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleOpenLayoutEditor = useCallback(() => {
    setDraftSettings({
      ...controlsSettingsRef.current,
      placements: clonePlacements(controlsSettingsRef.current.placements),
    });
    setSelectedControl('cast');
    if (hud.phase === 'playing') {
      resumeAfterLayoutRef.current = true;
      engineRef.current?.setPaused(true);
    } else {
      resumeAfterLayoutRef.current = false;
    }
    setLayoutEditorOpen(true);
  }, [hud.phase]);

  const handleMoveControl = useCallback((id: ControlSlotId, xPct: number, yPct: number) => {
    setDraftSettings((prev) => ({
      ...prev,
      placements: {
        ...prev.placements,
        [id]: {
          ...prev.placements[id],
          x: xPct,
          y: yPct,
        },
      },
    }));
  }, []);

  const handleSaveLayoutEditor = useCallback(() => {
    const saved: ControlsSettings = {
      ...draftSettings,
      placements: clonePlacements(draftSettings.placements),
    };
    setControlsSettings(saved);
    saveControlsSettings(saved);
    setLayoutEditorOpen(false);
    if (resumeAfterLayoutRef.current) {
      resumeAfterLayoutRef.current = false;
      engineRef.current?.setPaused(false);
    }
  }, [draftSettings]);

  const handleCancelLayoutEditor = useCallback(() => {
    setLayoutEditorOpen(false);
    if (resumeAfterLayoutRef.current) {
      resumeAfterLayoutRef.current = false;
      engineRef.current?.setPaused(false);
    }
  }, []);

  const handleStartSolo = useCallback(() => {
    setForgeOpen(false);
    setLanOpen(false);
    setLayoutEditorOpen(false);
    engineRef.current?.startSoloMatch();
  }, []);

  const handleHostLan = useCallback(
    (wizardName: string, customCode?: string, serverUrl?: string) => {
      setLanError(null);
      engineRef.current?.connectLan('host', wizardName, customCode, serverUrl);
    },
    []
  );

  const handleJoinLan = useCallback(
    (wizardName: string, code: string, serverUrl?: string) => {
      setLanError(null);
      engineRef.current?.connectLan('join', wizardName, code, serverUrl);
    },
    []
  );

  const handleSaveGrimoire = useCallback((recipes: [SpellRecipe, SpellRecipe, SpellRecipe]) => {
    setGrimoire(recipes);
    engineRef.current?.setGrimoire(recipes);
  }, []);

  const handleCycleWeave = useCallback((hand: 'left' | 'right') => {
    engineRef.current?.cycleWeaveRune(hand);
    if (engineRef.current) {
      const latest = engineRef.current.getGrimoire();
      setGrimoire([{ ...latest[0] }, { ...latest[1] }, { ...latest[2] }]);
    }
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0e0c14]">
      {/* Isolated WebGL Canvas Container — React state updates never recreate this canvas */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Title Screen over live orbiting 3D Sky-Sanctum */}
      {hud.phase === 'title' && !layoutEditorOpen && (
        <TitleScreen
          onStartSolo={handleStartSolo}
          onOpenLan={() => {
            setLanError(null);
            setLanOpen(true);
          }}
          onOpenForge={() => setForgeOpen(true)}
          onOpenControls={handleOpenLayoutEditor}
          touchEnabled={touchEnabled}
          muted={muted}
          onToggleMute={handleToggleMute}
          modalOpen={forgeOpen || lanOpen || layoutEditorOpen}
        />
      )}

      {/* Active Gameplay HUD, Android Touch Controls, Pause & Match Overlays */}
      {hud.phase !== 'title' && (
        <GameHud
          hud={hud}
          grimoire={grimoire}
          controlsSettings={layoutEditorOpen ? draftSettings : controlsSettings}
          layoutEditorOpen={layoutEditorOpen}
          muted={muted}
          touchEnabled={touchEnabled}
          onToggleMute={handleToggleMute}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          onOpenLayoutEditor={handleOpenLayoutEditor}
          onPause={() => engineRef.current?.setPaused(true)}
          onResume={() => engineRef.current?.setPaused(false)}
          onRematch={() => engineRef.current?.requestRematch()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
          onOpenForge={() => setForgeOpen(true)}
          onSelectSlot={(idx) => engineRef.current?.selectSlot(idx)}
          onCycleWeave={handleCycleWeave}
          onTouchMove={(nx, ny) => engineRef.current?.setTouchMove(nx, ny)}
          onTouchLook={(dx, dy) => engineRef.current?.addTouchLook(dx, dy)}
          onCastStart={() => engineRef.current?.triggerCastStart()}
          onCastRelease={() => engineRef.current?.triggerCastRelease()}
          onWard={() => engineRef.current?.triggerWard()}
          onBlink={() => engineRef.current?.triggerBlink()}
          onJump={() => engineRef.current?.triggerJump()}
        />
      )}

      {/* Live Interactive Touch Layout & Camera Editor (works from Title Screen or Mid-Duel) */}
      {layoutEditorOpen && (
        <>
          <AndroidTouchOverlay
            hud={hud}
            grimoire={grimoire}
            settings={draftSettings}
            editMode
            selectedControl={selectedControl}
            onSelectControl={setSelectedControl}
            onMoveControl={handleMoveControl}
            onMove={() => {}}
            onLook={() => {}}
            onCastStart={() => {}}
            onCastRelease={() => {}}
            onWard={() => {}}
            onBlink={() => {}}
            onJump={() => {}}
            onSelectSlot={() => {}}
            onCycleWeave={() => {}}
          />
          <LayoutEditorOverlay
            settings={draftSettings}
            selectedControl={selectedControl}
            onChangeSettings={setDraftSettings}
            onSaveAndClose={handleSaveLayoutEditor}
            onCancel={handleCancelLayoutEditor}
          />
        </>
      )}

      {/* Handcrafted Spell Forge Modal */}
      {forgeOpen && (
        <GrimoireForge
          grimoire={grimoire}
          onSave={handleSaveGrimoire}
          onClose={() => setForgeOpen(false)}
        />
      )}

      {/* LAN & Room PvP Lobby Modal */}
      {lanOpen && (
        <LanLobbyModal
          onHost={handleHostLan}
          onJoin={handleJoinLan}
          onClose={() => setLanOpen(false)}
          errorMessage={lanError}
          initialRoomCode={initialRoomCode}
        />
      )}

      {/* Non-intrusive Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
