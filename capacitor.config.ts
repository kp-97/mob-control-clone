import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mobrush.adfree',
  appName: 'Mob Rush',
  webDir: 'dist',
  android: {
    backgroundColor: '#eab652',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
    },
  },
};

export default config;
