let expoUpdatesModule: any | null = null;
let didResolve = false;

function resolveExpoUpdatesModule(): any | null {
  if (didResolve) return expoUpdatesModule;
  didResolve = true;
  try {
    // Keep this as a runtime require so old native builds
    // without ExpoUpdates do not crash at import time.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    expoUpdatesModule = require('expo-updates');
  } catch {
    expoUpdatesModule = null;
  }
  return expoUpdatesModule;
}

export function getExpoUpdates(): any | null {
  return resolveExpoUpdatesModule();
}

export function useSafeExpoUpdates(): {
  downloadProgress?: number;
  isDownloading: boolean;
  isUpdatePending: boolean;
  isRestarting: boolean;
} {
  const updates = resolveExpoUpdatesModule();
  if (updates?.useUpdates) {
    return updates.useUpdates();
  }
  return {
    downloadProgress: 0,
    isDownloading: false,
    isUpdatePending: false,
    isRestarting: false,
  };
}
