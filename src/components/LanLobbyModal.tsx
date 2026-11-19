import React, { useEffect, useState, useCallback } from 'react';
import { Wifi, X, RefreshCw, Copy, Check, Users, Smartphone, Server } from 'lucide-react';
import {
  buildApiUrl,
  getArenaServerUrl,
  isNativeAndroidApp,
  setArenaServerUrl,
} from '../game/serverConfig';
import { LanInfoResponse } from '../game/types';

interface LanLobbyModalProps {
  onHost: (wizardName: string, customCode?: string, serverUrl?: string) => void;
  onJoin: (wizardName: string, code: string, serverUrl?: string) => void;
  onClose: () => void;
  errorMessage: string | null;
  initialRoomCode?: string;
}

export const LanLobbyModal: React.FC<LanLobbyModalProps> = ({
  onHost,
  onJoin,
  onClose,
  errorMessage,
  initialRoomCode = '',
}) => {
  const [wizardName, setWizardName] = useState('Archmage');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [serverInput, setServerInput] = useState(() => getArenaServerUrl());
  const [activeServerUrl, setActiveServerUrl] = useState(() => getArenaServerUrl());
  const [lanInfo, setLanInfo] = useState<LanInfoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isApk = isNativeAndroidApp();

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode);
    }
  }, [initialRoomCode]);

  const fetchLanInfo = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(buildApiUrl('/api/lan-info', activeServerUrl));
      if (res.ok) {
        const data = (await res.json()) as LanInfoResponse;
        setLanInfo(data);
      } else {
        setLanInfo(null);
      }
    } catch {
      setLanInfo(null);
    } finally {
      setLoading(false);
    }
  }, [activeServerUrl]);

  useEffect(() => {
    void fetchLanInfo();
    const timer = window.setInterval(() => {
      void fetchLanInfo();
    }, 3500);
    return () => window.clearInterval(timer);
  }, [fetchLanInfo]);

  const handleApplyServer = () => {
    const saved = setArenaServerUrl(serverInput);
    setServerInput(saved);
    setActiveServerUrl(saved);
  };

  const isLocalHost =
    !isApk &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const shareUrl =
    isLocalHost && lanInfo && lanInfo.addresses.length > 0
      ? `http://${lanInfo.addresses[0]}:${lanInfo.port}`
      : activeServerUrl;

  const handleCopyUrl = () => {
    try {
      void navigator.clipboard.writeText(shareUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/85 p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-[#d4a459]/45 bg-[#141020] text-[#f5ece0] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#d4a459]/25 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Wifi size={18} className="text-[#38bdf8]" />
            <h2 className="font-display text-lg font-bold tracking-[0.14em] text-[#f7e7c8] uppercase">
              LAN &amp; Friend PvP Arena
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#d4a459]/30 p-1.5 text-[#cbbca8] hover:border-[#f0c77c] hover:text-white"
            aria-label="Close LAN Lobby"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto p-5">
          {/* Arena Server / LAN IP Configuration (works natively inside Android APK!) */}
          <div className="rounded border border-[#38bdf8]/35 bg-[#0f1a2a] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#7dd3fc] uppercase">
                {isApk ? <Server size={15} /> : <Smartphone size={15} />}
                {isApk ? 'Arena Server / Wi-Fi LAN Host' : 'Play With a Friend on Android / Wi-Fi'}
              </div>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex items-center gap-1 rounded border border-[#38bdf8]/40 bg-[#152840] px-2.5 py-1 text-[11px] font-semibold text-[#bae6fd] hover:bg-[#1b3554]"
              >
                {copiedUrl ? <Check size={12} /> : <Copy size={12} />}
                {copiedUrl ? 'Copied' : 'Copy Link'}
              </button>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={serverInput}
                onChange={(e) => setServerInput(e.target.value)}
                placeholder="http://192.168.1.42:3000"
                className="font-mono-num w-full rounded border border-[#38bdf8]/30 bg-[#0b1320] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7dd3fc]"
              />
              <button
                type="button"
                onClick={handleApplyServer}
                className="shrink-0 rounded border border-[#38bdf8]/50 bg-[#152d47] px-3 py-1.5 text-[11px] font-bold tracking-wider text-[#d6f0ff] uppercase hover:bg-[#1c3d5e]"
              >
                Connect
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-[#9eb7cf]">
              Use the hosted URL to duel anywhere, or enter a local Wi-Fi LAN server IP (e.g.{' '}
              <span className="font-mono-num text-[#e0f2fe]">http://192.168.1.10:3000</span>) for offline LAN play.
            </p>
          </div>

          {/* Wizard Name */}
          <div>
            <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#c7b7a3] uppercase">
              Wizard Title
            </label>
            <input
              type="text"
              maxLength={18}
              value={wizardName}
              onChange={(e) => setWizardName(e.target.value)}
              placeholder="Archmage"
              className="w-full rounded border border-[#d4a459]/35 bg-[#1b152b] px-3 py-2.5 text-sm text-white outline-none focus:border-[#e4b464]"
            />
          </div>

          {errorMessage && (
            <div className="rounded border border-rose-500/50 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          {/* Host or Join by Code */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onHost(wizardName, undefined, activeServerUrl)}
              className="flex flex-col items-center justify-center rounded border border-[#f5c778] bg-[#b8471c] px-4 py-3.5 text-center transition-colors hover:bg-[#cf5323]"
            >
              <span className="font-display text-sm font-bold tracking-[0.14em] text-white uppercase">
                Host New Sanctum
              </span>
              <span className="mt-0.5 text-[11px] text-[#ffe4cc]">
                Creates a LAN room &amp; code
              </span>
            </button>

            <div className="flex flex-col justify-between gap-2 rounded border border-[#d4a459]/30 bg-[#1a1428] p-3">
              <div className="text-[11px] font-semibold tracking-[0.12em] text-[#c7b7a3] uppercase">
                Join By Room Code
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ABCD"
                  className="font-mono-num w-full rounded border border-[#d4a459]/35 bg-[#110d1b] px-3 py-1.5 text-center text-sm font-bold tracking-[0.25em] text-white uppercase outline-none focus:border-[#e4b464]"
                />
                <button
                  type="button"
                  disabled={joinCode.trim().length < 4}
                  onClick={() => onJoin(wizardName, joinCode.trim(), activeServerUrl)}
                  className="rounded border border-[#e4b464] bg-[#2a2042] px-3.5 py-1.5 font-display text-xs font-bold tracking-wider text-[#f7e7c8] uppercase disabled:opacity-40 hover:bg-[#382b57]"
                >
                  Join
                </button>
              </div>
            </div>
          </div>

          {/* Discovered Open LAN Rooms */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-[0.14em] text-[#c7b7a3] uppercase">
                Active Sanctum Rooms
              </span>
              <button
                type="button"
                onClick={() => void fetchLanInfo()}
                className="flex items-center gap-1 text-[11px] text-[#b4a490] hover:text-white"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>

            {lanInfo && lanInfo.rooms.length > 0 ? (
              <div className="flex flex-col gap-2">
                {lanInfo.rooms.map((room) => (
                  <div
                    key={room.code}
                    className="flex items-center justify-between rounded border border-[#d4a459]/25 bg-[#1a1428] px-3.5 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num rounded bg-[#2c2144] px-2 py-0.5 text-xs font-bold tracking-widest text-[#f5c778]">
                          {room.code}
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {room.hostName}&apos;s Sanctum
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#a99b88]">
                        <Users size={11} />
                        <span>
                          {room.players}/{room.maxPlayers} Wizards · Round {room.roundNumber}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={room.players >= room.maxPlayers}
                      onClick={() => onJoin(wizardName, room.code, activeServerUrl)}
                      className="rounded border border-[#38bdf8]/55 bg-[#10263a] px-3 py-1.5 text-xs font-bold tracking-wider text-[#bae6fd] uppercase disabled:opacity-40 hover:bg-[#173652]"
                    >
                      {room.players >= room.maxPlayers ? 'Full' : 'Duel'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded border border-dashed border-[#d4a459]/20 bg-[#110d1b] px-4 py-5 text-center text-xs text-[#9b8d7d]">
                No open rooms on this server yet. Tap <strong className="text-[#f0c77c]">Host New Sanctum</strong> to open an arena!
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
