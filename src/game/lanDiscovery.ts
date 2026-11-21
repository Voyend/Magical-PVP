import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { ArenaId, HapticPattern, LanMatchMode, UdpDiscoveredHost } from './types';

export interface LocalHostStartResult {
  ip: string;
  port: number;
  roomCode: string;
  wsUrl: string;
  shareUrl: string;
}

export interface DiscoverySnapshot {
  localIp: string;
  hosts: UdpDiscoveredHost[];
}

interface LanArenaPluginContract {
  getLocalIp(): Promise<{ ip: string }>;
  startHosting(options: {
    hostName: string;
    roomCode?: string;
    port?: number;
    arenaId?: ArenaId;
    lanMode?: LanMatchMode;
    eventsEnabled?: boolean;
  }): Promise<LocalHostStartResult>;
  stopHosting(): Promise<void>;
  startDiscovery(): Promise<DiscoverySnapshot>;
  stopDiscovery(): Promise<void>;
  getDiscoveredHosts(): Promise<DiscoverySnapshot>;
  vibrate(options: { pattern: HapticPattern }): Promise<void>;
  addListener(
    eventName: 'hostsUpdated',
    listenerFunc: (snapshot: DiscoverySnapshot) => void
  ): Promise<PluginListenerHandle>;
}

const LanArenaNative = registerPlugin<LanArenaPluginContract>('LanArena');

export function supportsNativeOfflineLan(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LanArena');
  } catch {
    return false;
  }
}

export async function startNativeLanHost(
  hostName: string,
  options?: {
    roomCode?: string;
    arenaId?: ArenaId;
    lanMode?: LanMatchMode;
    eventsEnabled?: boolean;
  }
): Promise<LocalHostStartResult> {
  return LanArenaNative.startHosting({
    hostName: hostName.trim() || 'Archmage',
    roomCode: options?.roomCode?.trim() || '',
    port: 38420,
    arenaId: options?.arenaId ?? 'sanctum',
    lanMode: options?.lanMode ?? 'ffa',
    eventsEnabled: options?.eventsEnabled ?? true,
  });
}

export async function stopNativeLanHost(): Promise<void> {
  if (!supportsNativeOfflineLan()) return;
  try {
    await LanArenaNative.stopHosting();
  } catch {
    // ignore
  }
}

export async function startNativeUdpDiscovery(
  onUpdate: (snapshot: DiscoverySnapshot) => void
): Promise<{ snapshot: DiscoverySnapshot; stop: () => Promise<void> }> {
  const handle = await LanArenaNative.addListener('hostsUpdated', onUpdate);
  const snapshot = await LanArenaNative.startDiscovery();
  return {
    snapshot,
    stop: async () => {
      try {
        await handle.remove();
      } catch {
        // ignore
      }
      try {
        await LanArenaNative.stopDiscovery();
      } catch {
        // ignore
      }
    },
  };
}

export async function refreshNativeUdpDiscovery(): Promise<DiscoverySnapshot> {
  return LanArenaNative.getDiscoveredHosts();
}

const WEB_HAPTIC_MS: Record<HapticPattern, number | number[]> = {
  cast: 16,
  hit: 24,
  parry: [24, 30, 42],
  damage: [35, 25, 35],
  pickup: [18, 22, 28],
  quake: [45, 35, 50],
};

export function triggerHaptic(pattern: HapticPattern, enabled = true): void {
  if (!enabled) return;
  if (supportsNativeOfflineLan()) {
    void LanArenaNative.vibrate({ pattern }).catch(() => {
      // ignore if device lacks vibrator
    });
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(WEB_HAPTIC_MS[pattern]);
    }
  } catch {
    // ignore
  }
}
