import React, { useState } from 'react';
import { Download, Smartphone, X, Copy, Check, WifiOff } from 'lucide-react';
import { isNativeAndroidApp } from '../game/serverConfig';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Automatically suppress once launched as an installed standalone Android/iOS app or native APK
  if (isInstalled || isNativeAndroidApp()) {
    return null;
  }

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopy = () => {
    try {
      void navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={
          compact
            ? 'pointer-events-auto flex items-center gap-1.5 rounded border border-[#38bdf8]/45 bg-[#102438]/90 px-3 py-2 text-xs font-semibold tracking-wider text-[#bae6fd] uppercase transition-colors hover:border-[#7dd3fc] hover:text-white'
            : 'pointer-events-auto flex items-center gap-2 rounded border border-[#38bdf8]/55 bg-[#102438]/92 px-5 py-3.5 font-display text-xs font-bold tracking-[0.15em] text-[#d6f0ff] uppercase transition-colors hover:border-[#7dd3fc] hover:bg-[#173450]'
        }
      >
        {isInstallable ? <Download size={15} className="text-[#38bdf8]" /> : <Smartphone size={15} className="text-[#38bdf8]" />}
        {isInstallable ? 'Install Android App' : isIOS ? 'Install on iOS' : 'Install on Android'}
      </button>

      {showGuide && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#090710]/85 p-4 text-left">
          <div className="w-full max-w-md rounded-lg border border-[#d4a459]/45 bg-[#141020] p-5 text-[#f5ece0] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#d4a459]/25 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone size={18} className="text-[#38bdf8]" />
                <h3 className="font-display text-base font-bold tracking-[0.12em] text-[#f7e7c8] uppercase">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install on Android'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded border border-[#d4a459]/30 p-1 text-[#cbbca8] hover:text-white"
                aria-label="Close install guide"
              >
                <X size={16} />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#dfd3c3]">
                <li>
                  <strong className="text-white">1.</strong> Open this page in <strong>Safari</strong>.
                </li>
                <li>
                  <strong className="text-white">2.</strong> Tap the <strong>Share</strong> button in the bottom toolbar.
                </li>
                <li>
                  <strong className="text-white">3.</strong> Tap <strong>Add to Home Screen</strong> to install Shattered Sanctum as a full-screen app.
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#dfd3c3]">
                <li>
                  <strong className="text-white">1.</strong> Open the app URL below directly in <strong>Chrome on Android</strong> (outside embedded previews).
                </li>
                <li>
                  <strong className="text-white">2.</strong> Tap the in-app <strong>Install Android App</strong> button or Chrome&apos;s <strong>⋮ menu → Install app</strong>.
                </li>
                <li>
                  <strong className="text-white">3.</strong> Launch <strong>Sanctum</strong> from your Android Home Screen — it runs full-screen with touch controls, and Solo mode works offline!
                </li>
              </ol>
            )}

            <div className="mt-4 rounded border border-[#38bdf8]/35 bg-[#0f1a2a] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold tracking-wider text-[#7dd3fc] uppercase">
                  App Link (Share With Friend Too)
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1 rounded border border-[#38bdf8]/40 bg-[#152840] px-2 py-1 text-[10px] font-semibold text-[#bae6fd] hover:bg-[#1b3554]"
                >
                  {copied ? <Check size={11} /> : <Copy size={11} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="font-mono-num mt-1.5 break-all text-[11px] text-white">
                {appUrl}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded border border-[#d4a459]/45 bg-[#1e1730] py-2.5 font-display text-xs font-bold tracking-[0.14em] text-[#f3e3c6] uppercase hover:border-[#f0c77c]"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed top-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded border border-[#f59e0b]/60 bg-[#291b09]/95 px-3 py-1.5 text-[11px] font-semibold text-[#fde68a] shadow-lg">
      <WifiOff size={13} />
      <span>Offline Mode — Solo Duel available; reconnect for PvP rooms</span>
    </div>
  );
};
