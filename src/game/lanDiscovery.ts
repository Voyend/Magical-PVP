import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { UdpDiscoveredHost } from './types';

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
  }): Promise<LocalHostStartResult>;
  stopHosting(): Promise<void>;
  startDiscovery(): Promise<DiscoverySnapshot>;
  stopDiscovery(): Promise<void>;
  getDiscoveredHosts(): Promise<DiscoverySnapshot>;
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
  roomCode?: string
): Promise<LocalHostStartResult> {
  return LanArenaNative.startHosting({
    hostName: hostName.trim() || 'Archmage',
    roomCode: roomCode?.trim() || '',
    port: 38420,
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
