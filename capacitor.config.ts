import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sdgenesis.gedarefzerohour',
  appName: 'القضارف: ساعة الصفر',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#14100c',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
