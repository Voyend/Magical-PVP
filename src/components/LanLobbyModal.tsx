import React, { useEffect, useState, useCallback } from 'react';
import {
  Wifi,
  X,
  RefreshCw,
  Users,
  Radio,
  ChevronDown,
  ChevronUp,
  Server,
  Zap,
} from 'lucide-react';
import { ARENA_ORDER, ARENA_THEMES, sanitizeArenaId } from '../game/arenaLayout';
import { ARENA_I18N, LAN_MODE_I18N, Language, STRINGS } from '../game/i18n';
import {
  refreshNativeUdpDiscovery,
  startNativeUdpDiscovery,
  supportsNativeOfflineLan,
} from '../game/lanDiscovery';
import { buildApiUrl, getArenaServerUrl, setArenaServerUrl } from '../game/serverConfig';
import {
  ArenaId,
  LanInfoResponse,
  LanMatchMode,
  UdpDiscoveredHost,
} from '../game/types';

export interface LanHostOptions {
  arenaId: ArenaId;
  lanMode: LanMatchMode;
  eventsEnabled: boolean;
}

interface LanLobbyModalProps {
  lang: Language;
  defaultArenaId: ArenaId;
  defaultEventsEnabled: boolean;
  onHost: (
    wizardName: string,
    opts: LanHostOptions,
    customCode?: string,
    serverUrl?: string
  ) => void;
  onHostOfflineWifi: (wizardName: string, opts: LanHostOptions) => void;
  onJoin: (wizardName: string, code: string, serverUrl?: string) => void;
  onClose: () => void;
  errorMessage: string | null;
  initialRoomCode?: string;
}

export const LanLobbyModal: React.FC<LanLobbyModalProps> = ({
  lang,
  defaultArenaId,
  defaultEventsEnabled,
  onHost,
  onHostOfflineWifi,
  onJoin,
  onClose,
  errorMessage,
  initialRoomCode = '',
}) => {
  const t = STRINGS[lang];
  const arenaLabels = ARENA_I18N[lang];
  const modeLabels = LAN_MODE_I18N[lang];
  const isNativeLan = supportsNativeOfflineLan();

  const [wizardName, setWizardName] = useState(lang === 'ar' ? 'الساحر' : 'Archmage');
  const [hostArenaId, setHostArenaId] = useState<ArenaId>(defaultArenaId);
  const [hostMode, setHostMode] = useState<LanMatchMode>('ffa');
  const [hostEvents, setHostEvents] = useState<boolean>(defaultEventsEnabled);

  const [localIp, setLocalIp] = useState<string>('');
  const [udpHosts, setUdpHosts] = useState<UdpDiscoveredHost[]>([]);
  const [lanInfo, setLanInfo] = useState<LanInfoResponse | null>(null);
  const [scanning, setScanning] = useState(true);

  const [showManual, setShowManual] = useState(Boolean(initialRoomCode));
  const [manualHost, setManualHost] = useState(() =>
    isNativeLan ? '' : getArenaServerUrl()
  );
  const [manualCode, setManualCode] = useState(initialRoomCode);

  useEffect(() => {
    if (initialRoomCode) {
      setManualCode(initialRoomCode);
      setShowManual(true);
    }
  }, [initialRoomCode]);

  // Native Android Offline UDP Discovery (port 41234)
  useEffect(() => {
    if (!isNativeLan) return;
    let cancelled = false;
    let stopFn: (() => Promise<void>) | null = null;

    setScanning(true);
    void startNativeUdpDiscovery((snapshot) => {
      if (cancelled) return;
      if (snapshot.localIp) setLocalIp(snapshot.localIp);
      setUdpHosts(Array.isArray(snapshot.hosts) ? snapshot.hosts : []);
    })
      .then(({ snapshot, stop }) => {
        if (cancelled) {
          void stop();
          return;
        }
        stopFn = stop;
        if (snapshot.localIp) setLocalIp(snapshot.localIp);
        setUdpHosts(Array.isArray(snapshot.hosts) ? snapshot.hosts : []);
        setScanning(false);
      })
      .catch(() => {
        if (!cancelled) setScanning(false);
      });

    return () => {
      cancelled = true;
      if (stopFn) {
        void stopFn();
      }
    };
  }, [isNativeLan]);

  // Web / Desktop Server LAN Info + Server-side UDP discovered hosts
  const fetchWebLanInfo = useCallback(async () => {
    if (isNativeLan) return;
    setScanning(true);
    try {
      const serverBase = manualHost.trim() || getArenaServerUrl();
      const res = await fetch(buildApiUrl('/api/lan-info', serverBase));
      if (res.ok) {
        const data = (await res.json()) as LanInfoResponse;
        setLanInfo(data);
        if (data.addresses && data.addresses.length > 0) {
          setLocalIp(data.addresses[0]);
        }
        if (Array.isArray(data.udpHosts)) {
          setUdpHosts(data.udpHosts);
        }
      } else {
        setLanInfo(null);
      }
    } catch {
      setLanInfo(null);
    } finally {
      setScanning(false);
    }
  }, [isNativeLan, manualHost]);

  useEffect(() => {
    if (isNativeLan) return;
    void fetchWebLanInfo();
    const timer = window.setInterval(() => {
      void fetchWebLanInfo();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isNativeLan, fetchWebLanInfo]);

  const handleRefresh = async () => {
    if (isNativeLan) {
      setScanning(true);
      try {
        const snap = await refreshNativeUdpDiscovery();
        if (snap.localIp) setLocalIp(snap.localIp);
        setUdpHosts(Array.isArray(snap.hosts) ? snap.hosts : []);
      } catch {
        // ignore
      } finally {
        setScanning(false);
      }
    } else {
      await fetchWebLanInfo();
    }
  };

  const handleManualConnect = () => {
    const trimmed = manualHost.trim();
    if (!trimmed) return;
    const targetUrl = setArenaServerUrl(trimmed);
    onJoin(wizardName, manualCode.trim().toUpperCase(), targetUrl);
  };

  const webRooms = !isNativeLan && lanInfo ? lanInfo.rooms : [];
  const hostOpts: LanHostOptions = {
    arenaId: hostArenaId,
    lanMode: hostMode,
    eventsEnabled: hostEvents,
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/85 p-3 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-[#d4a459]/45 bg-[#141020] text-[#f5ece0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d4a459]/25 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Wifi size={18} className="text-[#38bdf8]" />
            <h2 className="font-display text-base font-bold tracking-[0.12em] text-[#f7e7c8] uppercase sm:text-lg">
              {t.lanModalTitle}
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

        <div className="flex flex-col gap-3.5 overflow-y-auto p-4 sm:p-5">
          {/* Local Wi-Fi UDP Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#38bdf8]/35 bg-[#0f1a2a] px-3.5 py-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#7dd3fc]">
              <Radio size={15} className="shrink-0 text-[#38bdf8]" />
              <span>{t.offlineWifiBadge}</span>
            </div>
            {localIp && localIp !== '127.0.0.1' && (
              <div className="flex items-center gap-1.5 text-[11px] text-[#bae6fd]">
                <span className="text-[#8cb2d1]">{t.localDeviceIp}:</span>
                <span className="font-mono-num rounded bg-[#142840] px-2 py-0.5 font-bold text-white">
                  {localIp}
                </span>
              </div>
            )}
          </div>

          {/* Wizard Name + Primary Host Button */}
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.12em] text-[#c7b7a3] uppercase">
                {t.wizardTitle}
              </label>
              <input
                type="text"
                maxLength={18}
                value={wizardName}
                onChange={(e) => setWizardName(e.target.value)}
                placeholder={t.wizardPlaceholder}
                className="w-full rounded border border-[#d4a459]/35 bg-[#1b152b] px-3 py-2 text-sm text-white outline-none focus:border-[#e4b464]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                if (isNativeLan) {
                  onHostOfflineWifi(wizardName, hostOpts);
                } else {
                  onHost(wizardName, hostOpts, undefined, manualHost.trim() || getArenaServerUrl());
                }
              }}
              className="flex flex-col items-center justify-center rounded border border-[#f5c778] bg-[#b8471c] px-4 py-2 text-center transition-colors hover:bg-[#cf5323] sm:self-end"
            >
              <span className="font-display text-xs font-bold tracking-[0.12em] text-white uppercase sm:text-sm">
                {isNativeLan ? t.hostLocalWifi : t.hostServerRoom}
              </span>
              <span className="mt-0.5 max-w-[230px] text-[10px] leading-tight text-[#ffe4cc]">
                {isNativeLan ? t.hostLocalDesc : t.hostServerDesc}
              </span>
            </button>
          </div>

          {/* Host Match Configuration: Mode (FFA / 2v2), 3 Arenas, Events Toggle */}
          <div className="grid gap-2.5 rounded border border-[#d4a459]/25 bg-[#181326] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold tracking-wider text-[#b4a490] uppercase">
                  {t.matchModeLabel}:
                </span>
                <button
                  type="button"
                  onClick={() => setHostMode('ffa')}
                  className={`rounded border px-2.5 py-1 text-[11px] font-bold uppercase ${
                    hostMode === 'ffa'
                      ? 'border-[#e4b464] bg-[#2a2042] text-white'
                      : 'border-white/15 bg-[#120e1c] text-[#a99b88]'
                  }`}
                >
                  {t.modeFfaFull}
                </button>
                <button
                  type="button"
                  onClick={() => setHostMode('teams')}
                  className={`rounded border px-2.5 py-1 text-[11px] font-bold uppercase ${
                    hostMode === 'teams'
                      ? 'border-[#38bdf8] bg-[#12263b] text-[#bae6fd]'
                      : 'border-white/15 bg-[#120e1c] text-[#a99b88]'
                  }`}
                >
                  {t.modeTeamsFull}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setHostEvents((v) => !v)}
                className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-bold uppercase ${
                  hostEvents
                    ? 'border-[#f59e0b]/60 bg-[#2d1d10] text-[#fde68a]'
                    : 'border-white/15 bg-[#120e1c] text-[#9b8d7d]'
                }`}
              >
                <Zap size={11} />
                {hostEvents ? t.eventsOn : t.eventsOff}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {ARENA_ORDER.map((id) => {
                const active = hostArenaId === id;
                const accent = ARENA_THEMES[id].accentHex;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setHostArenaId(id)}
                    className={`rounded border px-2 py-1.5 text-start transition-colors ${
                      active
                        ? 'bg-[#261d3b] text-white'
                        : 'border-white/10 bg-[#130f1e] text-[#b4a490] hover:border-white/25'
                    }`}
                    style={{ borderColor: active ? accent : undefined }}
                  >
                    <div className="truncate text-[11px] font-bold">{arenaLabels[id].name}</div>
                    <div className="truncate text-[9px] text-[#9f9180]">{arenaLabels[id].trait}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="rounded border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          {/* Auto-Discovered Nearby Wi-Fi Hosts (UDP Broadcast) */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-[0.12em] text-[#c7b7a3] uppercase">
                {t.discoveredHostsTitle}
              </span>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="flex items-center gap-1 text-[11px] text-[#b4a490] hover:text-white"
              >
                <RefreshCw size={12} className={scanning ? 'animate-spin' : ''} />
                {t.refresh}
              </button>
            </div>

            {udpHosts.length > 0 || webRooms.length > 0 ? (
              <div className="flex flex-col gap-2">
                {udpHosts.map((host) => {
                  const isFull = host.players >= host.maxPlayers;
                  const aId = sanitizeArenaId(host.arenaId);
                  const modeKey: LanMatchMode = host.lanMode === 'teams' ? 'teams' : 'ffa';
                  return (
                    <div
                      key={host.id}
                      className="flex items-center justify-between gap-2 rounded border border-[#38bdf8]/35 bg-[#151c2e] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">
                            {host.hostName}
                          </span>
                          {host.roomCode && (
                            <span className="font-mono-num rounded bg-[#272042] px-1.5 py-0.5 text-[10px] font-bold tracking-widest text-[#f5c778]">
                              {host.roomCode}
                            </span>
                          )}
                          <span className="rounded bg-[#10263a] px-1.5 py-0.5 text-[10px] font-bold text-[#7dd3fc]">
                            {modeLabels[modeKey]}
                          </span>
                          <span className="rounded bg-[#221a36] px-1.5 py-0.5 text-[10px] text-[#e8d5b7]">
                            {arenaLabels[aId].name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#a9b8c9]">
                          <span className="flex items-center gap-1">
                            <Users size={11} />
                            {t.wizardsCount
                              .replace('{p}', String(host.players))
                              .replace('{max}', String(host.maxPlayers))
                              .replace('{r}', String(host.roundNumber))}
                          </span>
                          <span className="font-mono-num text-[10px] text-[#7dd3fc]/80">
                            {host.ip}:{host.port}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() =>
                          onJoin(wizardName, host.roomCode, `ws://${host.ip}:${host.port}/ws`)
                        }
                        className="shrink-0 rounded border border-[#38bdf8]/65 bg-[#102b44] px-3 py-1.5 text-xs font-bold tracking-wider text-[#d6f0ff] uppercase disabled:opacity-40 hover:bg-[#173e61]"
                      >
                        {isFull ? t.full : t.joinDuel}
                      </button>
                    </div>
                  );
                })}

                {webRooms.map((room) => {
                  const isFull = room.players >= room.maxPlayers;
                  const aId = sanitizeArenaId(room.arenaId);
                  const modeKey: LanMatchMode = room.lanMode === 'teams' ? 'teams' : 'ffa';
                  return (
                    <div
                      key={room.code}
                      className="flex items-center justify-between gap-2 rounded border border-[#d4a459]/25 bg-[#1a1428] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num rounded bg-[#2c2144] px-2 py-0.5 text-xs font-bold tracking-widest text-[#f5c778]">
                            {room.code}
                          </span>
                          <span className="truncate text-sm font-semibold text-white">
                            {room.hostName}
                          </span>
                          <span className="rounded bg-[#10263a] px-1.5 py-0.5 text-[10px] font-bold text-[#7dd3fc]">
                            {modeLabels[modeKey]}
                          </span>
                          <span className="rounded bg-[#221a36] px-1.5 py-0.5 text-[10px] text-[#e8d5b7]">
                            {arenaLabels[aId].name}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#a99b88]">
                          <Users size={11} />
                          <span>
                            {t.wizardsCount
                              .replace('{p}', String(room.players))
                              .replace('{max}', String(room.maxPlayers))
                              .replace('{r}', String(room.roundNumber))}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isFull}
                        onClick={() =>
                          onJoin(wizardName, room.code, manualHost.trim() || getArenaServerUrl())
                        }
                        className="shrink-0 rounded border border-[#38bdf8]/55 bg-[#10263a] px-3 py-1.5 text-xs font-bold tracking-wider text-[#bae6fd] uppercase disabled:opacity-40 hover:bg-[#173652]"
                      >
                        {isFull ? t.full : t.joinDuel}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded border border-dashed border-[#38bdf8]/25 bg-[#101422] px-4 py-4 text-center text-xs leading-relaxed text-[#a8b6c7]">
                <div className="mb-1 text-[11px] font-semibold text-[#7dd3fc]">
                  {t.scanningWifi}
                </div>
                {isNativeLan ? t.noUdpHostsApk : t.noUdpHostsWeb}
              </div>
            )}
          </div>

          {/* Collapsible Manual IP : Port Fallback */}
          <div className="rounded border border-white/10 bg-[#181326]">
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[#cfc1ae] hover:text-white"
            >
              <span className="flex items-center gap-2">
                <Server size={13} className="text-[#d4a459]" />
                {t.manualConnectToggle}
              </span>
              {showManual ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {showManual && (
              <div className="flex flex-col gap-2 border-t border-white/10 px-3.5 py-3">
                <p className="text-[11px] leading-relaxed text-[#a79a8a]">
                  {t.manualConnectHint}
                </p>
                <div className="grid gap-2 sm:grid-cols-[1fr_130px_auto]">
                  <input
                    type="text"
                    dir="ltr"
                    value={manualHost}
                    onChange={(e) => setManualHost(e.target.value)}
                    placeholder={t.serverIpPlaceholder}
                    className="font-mono-num rounded border border-[#d4a459]/30 bg-[#100c1a] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#e4b464]"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={4}
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                    placeholder={t.roomCodePlaceholder}
                    className="font-mono-num rounded border border-[#d4a459]/30 bg-[#100c1a] px-2.5 py-1.5 text-center text-xs font-bold tracking-widest text-white uppercase outline-none focus:border-[#e4b464]"
                  />
                  <button
                    type="button"
                    disabled={!manualHost.trim()}
                    onClick={handleManualConnect}
                    className="rounded border border-[#e4b464] bg-[#2a2042] px-3 py-1.5 font-display text-xs font-bold tracking-wider text-[#f7e7c8] uppercase disabled:opacity-40 hover:bg-[#382b57]"
                  >
                    {t.connectManual}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
