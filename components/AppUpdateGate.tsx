import { AppUpdateFlow } from '@/components/app-update/AppUpdateFlow';
import { useMeeting } from '@/contexts/MeetingContext';
import { getExpoUpdates } from '@/utils/expoUpdatesSafe';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, StyleSheet, View } from 'react-native';

type Props = {
  children: React.ReactNode;
};

async function checkUpdateAvailable(): Promise<boolean> {
  const updates = getExpoUpdates();
  if (!updates) {
    return false;
  }
  if (__DEV__) {
    return false;
  }
  if (!updates.isEnabled) {
    return false;
  }
  try {
    const result = await updates.checkForUpdateAsync();
    return result.isAvailable;
  } catch {
    return false;
  }
}

export default function AppUpdateGate({ children }: Props) {
  const { isListening } = useMeeting();
  const isListeningRef = useRef(isListening);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  const [showUpdate, setShowUpdate] = useState(false);
  const appState = useRef(AppState.currentState);

  const runCheck = useCallback(async () => {
    const available = await checkUpdateAvailable();
    if (!available) {
      return;
    }
    if (isListeningRef.current) {
      return;
    }
    setShowUpdate(true);
  }, []);

  useEffect(() => {
    runCheck();
  }, [runCheck]);

  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        runCheck();
      }
      appState.current = next;
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [runCheck]);

  const handleDismissUpdate = useCallback(() => {
    setShowUpdate(false);
  }, []);

  return (
    <View style={styles.fill}>
      {children}
      {showUpdate ? (
        <View style={styles.overlay}>
          <AppUpdateFlow onDismiss={handleDismissUpdate} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
  },
});
