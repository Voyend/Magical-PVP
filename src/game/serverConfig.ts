import { Capacitor } from '@capacitor/core';

const STORAGE_KEY = 'sanctum_arena_server_url';

// Default cloud PvP server used when running standalone inside the Android APK
export const DEFAULT_REMOTE_SERVER_URL =
  'https://ais-pre-elflqvkdemmzf2w6lr2cn3-1003096288053.asia-southeast1.run.app';

export function isNativeAndroidApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function normalizeServerUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^(https?|wss?):\/\//i.test(trimmed)) return trimmed;
  // Local LAN IP or hostname without scheme defaults to http://
  return `http://${trimmed}`;
}

export function getArenaServerUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_REMOTE_SERVER_URL;
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved && saved.trim()) {
    return normalizeServerUrl(saved);
  }
  if (isNativeAndroidApp()) {
    return DEFAULT_REMOTE_SERVER_URL;
  }
  return window.location.origin;
}

export function setArenaServerUrl(url: string): string {
  const normalized = normalizeServerUrl(url);
  if (typeof window !== 'undefined') {
    if (!normalized) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    }
  }
  return getArenaServerUrl();
}

export function buildWsUrl(serverBaseUrl?: string): string {
  const base = normalizeServerUrl(serverBaseUrl || getArenaServerUrl());
  try {
    const u = new URL(base);
    if (u.protocol === 'ws:' || u.protocol === 'wss:') {
      return `${u.protocol}//${u.host}${u.pathname && u.pathname !== '/' ? u.pathname : '/ws'}`;
    }
    const wsProto = u.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${u.host}/ws`;
  } catch {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }
}

export function buildApiUrl(path: string, serverBaseUrl?: string): string {
  const base = normalizeServerUrl(serverBaseUrl || getArenaServerUrl());
  if (!base) return path;
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
