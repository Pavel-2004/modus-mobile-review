/**
 * Local API — backend on your machine.
 * Order: EXPO_PUBLIC_LOCAL_API_HOST → Metro dev host (same machine as API) → Android emulator → localhost.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const PORT = 3000;

function hostFromDevServer(): string | null {
  if (!__DEV__) return null;
  const uri = Constants.expoConfig?.hostUri;
  if (typeof uri === 'string') {
    const host = uri.replace(/^exp:\/\//i, '').split(':')[0];
    if (host) return host;
  }
  const dbg = (Constants.expoGoConfig as { debuggerHost?: string } | null)?.debuggerHost;
  if (typeof dbg === 'string') {
    const host = dbg.split(':')[0];
    if (host) return host;
  }
  return null;
}

function getLocalHost(): string {
  const envHost = process.env.EXPO_PUBLIC_LOCAL_API_HOST;
  if (envHost) return envHost;
  const fromMetro = hostFromDevServer();
  if (fromMetro) return fromMetro;
  if (Platform.OS === 'android') return '10.0.2.2';
  return 'localhost';
}

export const LOCAL_API_BASE = `http://${getLocalHost()}:${PORT}`;
export const LOCAL_WS_BASE = `ws://${getLocalHost()}:${PORT}/ws`;
