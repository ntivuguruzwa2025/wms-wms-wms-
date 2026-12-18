import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'rw.wms.app',
  appName: 'Workers Management System',
  webDir: 'dist',
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: true,
      showSplashScreenWhileBoot: true,
      backgroundColor: '#f8fafc',
      androidSplashScreenOpacity: 0.9,
      iosSplashScreenOpacity: 0.9,
      useStatusBarStyle: true,
      useImmersiveFullscreen: true,
    }
  }
};

export default config;
