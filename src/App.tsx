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
import {
  applyDocumentLanguage,
  Language,
  loadLanguage,
  saveLanguage,
  STRINGS,
} from './game/i18n';
import { startNativeLanHost, stopNativeLanHost } from './game/lanDiscovery';
import { isNativeAndroidApp } from './game/serverConfig';
import { DEFAULT_GRIMOIRE } from './game/spells';
import { ArenaId, HudSnapshot, LanMatchMode, LoadingProgress, SpellRecipe } from './game/types';
import { AndroidTouchOverlay } from './components/AndroidTouchOverlay';
import { GameHud } from './components/GameHud';
import { GrimoireForge } from './components/GrimoireForge';
import { LanHostOptions, LanLobbyModal } from './components/LanLobbyModal';
import { LayoutEditorOverlay } from './components/LayoutEditorOverlay';
import { LoadingOverlay } from './components/LoadingOverlay';
import { OfflineIndicator } from './components/PWAInstallButton';
import { TitleScreen } from './components/TitleScreen';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'solo',
  arenaId: 'sanctum',
  lanMode: 'ffa',
  eventsEnabled: true,
  cameraPerspective: 'first',
  hp: 100,
  maxHp: 100,
  shield: 0,
  maxShield: 50,
  mana: 100,
  maxMana: 100,
  selfAlive: true,
  selfTeam: 0,
  isHost: true,
  rivalName: 'Archmage Valen',
  rivalHp: 100,
  rivalMaxHp: 100,
  rivalConnected: true,
  playerRounds: 0,
  rivalRounds: 0,
  teamRounds: [0, 0],
  roster: [],
  matchStats: [],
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
  skill1Cooldown: 0,
  skill1MaxCooldown: 7.5,
  skill2Cooldown: 0,
  skill2MaxCooldown: 11,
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
  roundWinnerLabel: null,
  matchWinnerLabel: null,
  activeEvent: null,
  buffs: { overdrive: 0, aether: 0, zephyr: 0 },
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
  const [lang, setLang] = useState<Language>(() => loadLanguage());
  const [controlsSettings, setControlsSettings] = useState<ControlsSettings>(() =>
    loadControlsSettings()
  );
  const [selectedArenaId, setSelectedArenaId] = useState<ArenaId>(
    () => loadControlsSettings().preferredArenaId
  );
  const [eventsEnabled, setEventsEnabled] = useState(true);
  const [loading, setLoading] = useState<LoadingProgress>(() => ({
    active: true,
    isInitial: true,
    arenaId: loadControlsSettings().preferredArenaId,
    progress: 4,
    stage: 'init',
  }));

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
  const [localHostAddress, setLocalHostAddress] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [touchEnabled, setTouchEnabled] = useState(() => {
    if (typeof window === 'undefined') return false;
    return isNativeAndroidApp() || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  const controlsSettingsRef = useRef(controlsSettings);
  controlsSettingsRef.current = controlsSettings;

  useEffect(() => {
    applyDocumentLanguage(lang);
  }, [lang]);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const initialCfg = controlsSettingsRef.current;
    const engine = new SanctumEngine(
      mountEl,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
        },
        onLoadingProgress: (progress) => {
          setLoading(progress);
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
      },
      initialCfg.preferredArenaId
    );
    engine.setCameraSettings({
      sensitivity: initialCfg.lookSensitivity,
      deadzone: initialCfg.lookDeadzone,
      smoothing: initialCfg.lookSmoothing,
      invertY: initialCfg.invertY,
      perspective: initialCfg.cameraPerspective,
    });
    engine.setDeviceSettings({
      hapticsEnabled: initialCfg.hapticsEnabled,
      gyroEnabled: initialCfg.gyroEnabled,
      gyroSensitivity: initialCfg.gyroSensitivity,
      graphicsQuality: initialCfg.graphicsQuality,
    });
    engineRef.current = engine;

    return () => {
      void stopNativeLanHost();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Push live camera, haptics, gyro & graphics settings to the 3D engine
  useEffect(() => {
    const active = layoutEditorOpen ? draftSettings : controlsSettings;
    engineRef.current?.setCameraSettings({
      sensitivity: active.lookSensitivity,
      deadzone: active.lookDeadzone,
      smoothing: active.lookSmoothing,
      invertY: active.invertY,
      perspective: active.cameraPerspective,
    });
    engineRef.current?.setDeviceSettings({
      hapticsEnabled: active.hapticsEnabled,
      gyroEnabled: active.gyroEnabled,
      gyroSensitivity: active.gyroSensitivity,
      graphicsQuality: active.graphicsQuality,
    });
  }, [controlsSettings, draftSettings, layoutEditorOpen]);

  const handleToggleCameraPerspective = useCallback(() => {
    setControlsSettings((prev) => {
      const nextPersp = prev.cameraPerspective === 'third' ? 'first' : 'third';
      const next: ControlsSettings = { ...prev, cameraPerspective: nextPersp };
      saveControlsSettings(next);
      engineRef.current?.setCameraPerspective(nextPersp);
      return next;
    });
  }, []);

  const handleSelectArena = useCallback((arenaId: ArenaId) => {
    setSelectedArenaId(arenaId);
    engineRef.current?.setArena(arenaId);
    setControlsSettings((prev) => {
      const next = { ...prev, preferredArenaId: arenaId };
      saveControlsSettings(next);
      return next;
    });
  }, []);

  const handleToggleEvents = useCallback(() => {
    setEventsEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setEventsEnabled(next);
      return next;
    });
  }, []);

  const handleChangeLanguage = useCallback((next: Language) => {
    setLang(next);
    saveLanguage(next);
  }, []);

  const handleToggleLanguage = useCallback(() => {
    setLang((prev) => {
      const next: Language = prev === 'en' ? 'ar' : 'en';
      saveLanguage(next);
      return next;
    });
  }, []);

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
    void stopNativeLanHost();
    setLocalHostAddress(null);
    setForgeOpen(false);
    setLanOpen(false);
    setLayoutEditorOpen(false);
    engineRef.current?.startSoloMatch(selectedArenaId, eventsEnabled);
  }, [selectedArenaId, eventsEnabled]);

  const handleHostLan = useCallback(
    (wizardName: string, opts: LanHostOptions, customCode?: string, serverUrl?: string) => {
      void stopNativeLanHost();
      setLocalHostAddress(null);
      setLanError(null);
      engineRef.current?.connectLan('host', wizardName, customCode, serverUrl, opts);
    },
    []
  );

  const handleHostOfflineWifi = useCallback(
    async (wizardName: string, opts: LanHostOptions) => {
      setLanError(null);
      try {
        const res = await startNativeLanHost(wizardName, {
          arenaId: opts.arenaId,
          lanMode: opts.lanMode,
          eventsEnabled: opts.eventsEnabled,
        });
        setLocalHostAddress(`${res.ip}:${res.port}`);
        engineRef.current?.connectLan('host', wizardName, res.roomCode, res.wsUrl, opts);
      } catch {
        setLanError(STRINGS[lang].hostingStartError);
      }
    },
    [lang]
  );

  const handleJoinLan = useCallback(
    (wizardName: string, code: string, serverUrl?: string) => {
      void stopNativeLanHost();
      setLocalHostAddress(null);
      setLanError(null);
      engineRef.current?.connectLan('join', wizardName, code, serverUrl);
    },
    []
  );

  const handleUpdateLanConfig = useCallback(
    (cfg: { arenaId?: ArenaId; lanMode?: LanMatchMode; eventsEnabled?: boolean }) => {
      engineRef.current?.updateLanConfig(cfg);
    },
    []
  );

  const handleSwapLanTeam = useCallback(() => {
    engineRef.current?.swapLanTeam();
  }, []);

  const handleReturnTitle = useCallback(() => {
    void stopNativeLanHost();
    setLocalHostAddress(null);
    engineRef.current?.returnToTitle();
  }, []);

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
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Title Screen over live orbiting 3D Arena */}
      {hud.phase === 'title' && !layoutEditorOpen && (
        <TitleScreen
          lang={lang}
          selectedArenaId={selectedArenaId}
          eventsEnabled={eventsEnabled}
          onSelectArena={handleSelectArena}
          onToggleEvents={handleToggleEvents}
          onToggleLanguage={handleToggleLanguage}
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
          lang={lang}
          localHostAddress={localHostAddress}
          layoutEditorOpen={layoutEditorOpen}
          muted={muted}
          touchEnabled={touchEnabled}
          onToggleLanguage={handleToggleLanguage}
          onToggleMute={handleToggleMute}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          onToggleCameraPerspective={handleToggleCameraPerspective}
          onOpenLayoutEditor={handleOpenLayoutEditor}
          onPause={() => engineRef.current?.setPaused(true)}
          onResume={() => engineRef.current?.setPaused(false)}
          onRematch={() => engineRef.current?.requestRematch()}
          onReturnTitle={handleReturnTitle}
          onOpenForge={() => setForgeOpen(true)}
          onUpdateLanConfig={handleUpdateLanConfig}
          onSwapLanTeam={handleSwapLanTeam}
          onSelectSlot={(idx) => engineRef.current?.selectSlot(idx)}
          onCycleWeave={handleCycleWeave}
          onTouchMove={(nx, ny) => engineRef.current?.setTouchMove(nx, ny)}
          onTouchLook={(dx, dy) => engineRef.current?.addTouchLook(dx, dy)}
          onCastStart={() => engineRef.current?.triggerCastStart()}
          onCastRelease={() => engineRef.current?.triggerCastRelease()}
          onWard={() => engineRef.current?.triggerWard()}
          onBlink={() => engineRef.current?.triggerBlink()}
          onJump={() => engineRef.current?.triggerJump()}
          onSkill1={() => engineRef.current?.triggerSkillVolley()}
          onSkill2={() => engineRef.current?.triggerSkillBulwark()}
        />
      )}

      {/* Live Interactive Touch Layout, Camera, Gyro & Graphics Editor */}
      {layoutEditorOpen && (
        <>
          <AndroidTouchOverlay
            hud={hud}
            grimoire={grimoire}
            settings={draftSettings}
            lang={lang}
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
            onSkill1={() => {}}
            onSkill2={() => {}}
            onSelectSlot={() => {}}
            onCycleWeave={() => {}}
          />
          <LayoutEditorOverlay
            settings={draftSettings}
            selectedControl={selectedControl}
            lang={lang}
            onChangeLanguage={handleChangeLanguage}
            onChangeSettings={setDraftSettings}
            onSaveAndClose={handleSaveLayoutEditor}
            onCancel={handleCancelLayoutEditor}
          />
        </>
      )}

      {/* Handcrafted Spell Forge Modal */}
      {forgeOpen && (
        <GrimoireForge
          lang={lang}
          grimoire={grimoire}
          onSave={handleSaveGrimoire}
          onClose={() => setForgeOpen(false)}
        />
      )}

      {/* Local Wi-Fi UDP LAN 4-Player PvP Lobby Modal */}
      {lanOpen && (
        <LanLobbyModal
          lang={lang}
          defaultArenaId={selectedArenaId}
          defaultEventsEnabled={eventsEnabled}
          onHost={handleHostLan}
          onHostOfflineWifi={(name, opts) => void handleHostOfflineWifi(name, opts)}
          onJoin={handleJoinLan}
          onClose={() => setLanOpen(false)}
          errorMessage={lanError}
          initialRoomCode={initialRoomCode}
        />
      )}

      {/* Non-intrusive Offline Connectivity Indicator */}
      <OfflineIndicator lang={lang} />

      {/* Off-Thread Resource & Map Loading Progress Overlay */}
      <LoadingOverlay loading={loading} lang={lang} />
    </div>
  );
}
