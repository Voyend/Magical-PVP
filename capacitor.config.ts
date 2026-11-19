import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shatteredsanctum.arena',
  appName: 'Shattered Sanctum',
  webDir: 'dist',
  server: {
    // Use http scheme on Android so local Wi-Fi LAN servers (http://192.168.x.x:3000 & ws://)
    // are allowed without mixed-content blocking in Android WebView.
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#0e0c14',
    webContentsDebuggingEnabled: false,
  },
};

export default config;
