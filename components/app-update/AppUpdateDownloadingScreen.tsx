import { AppUpdateShell } from '@/components/app-update/AppUpdateShell';
import { AppText } from '@/components/ui/AppText';
import { getExpoUpdates, useSafeExpoUpdates } from '@/utils/expoUpdatesSafe';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';

const STORE_URL_IOS =
  'https://apps.apple.com/ca/app/modus-meeting-assistant/id6752677240';
const STORE_URL_ANDROID =
  'https://play.google.com/store/apps/details?id=com.pavelhalko.motus';

export type AppUpdateDownloadingScreenProps = {
  /** After a failed download, return to the prompt step. */
  onBackToPrompt: () => void;
};

function clampPercent(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function AppUpdateDownloadingScreen({ onBackToPrompt }: AppUpdateDownloadingScreenProps) {
  const { downloadProgress, isDownloading, isUpdatePending, isRestarting } = useSafeExpoUpdates();

  const [phase, setPhase] = useState<'downloading' | 'error'>('downloading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const percent = useMemo(() => {
    if (isRestarting || isUpdatePending) {
      return 100;
    }
    if (typeof downloadProgress === 'number') {
      return clampPercent(downloadProgress * 100);
    }
    if (isDownloading) {
      return 0;
    }
    return 0;
  }, [downloadProgress, isDownloading, isRestarting, isUpdatePending]);

  const headline = useMemo(() => {
    if (phase === 'error') return 'We couldn’t download this update';
    if (isRestarting) return 'Restarting…';
    if (isUpdatePending) return 'Applying update…';
    return 'Downloading update';
  }, [isRestarting, isUpdatePending, phase]);

  const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  const storeFromPhrase =
    Platform.OS === 'ios' ? 'from the App Store' : 'from Google Play';
  const storeButtonLabel =
    Platform.OS === 'ios' ? 'Open in App Store' : 'Open in Google Play';

  const runDownload = useCallback(async () => {
    const updates = getExpoUpdates();
    setPhase('downloading');
    setErrorMessage(null);

    if (!updates || !updates.isEnabled || __DEV__) {
      setPhase('error');
      setErrorMessage('Updates are not available in this build.');
      return;
    }

    try {
      await updates.fetchUpdateAsync();
      await updates.reloadAsync();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Something went wrong. Please try again.';
      setPhase('error');
      setErrorMessage(msg);
    }
  }, []);

  useEffect(() => {
    runDownload();
  }, [runDownload]);

  const handleOpenStore = useCallback(async () => {
    const url = Platform.select({
      ios: STORE_URL_IOS,
      android: STORE_URL_ANDROID,
      default: STORE_URL_ANDROID,
    });
    try {
      await Linking.openURL(url);
    } catch {
      // no-op; user can open the store manually
    }
  }, []);

  if (phase === 'error') {
    return (
      <AppUpdateShell>
        <View style={styles.centerBlock}>
          <AppText variant="h2" style={styles.title}>
            {headline}
          </AppText>
          <AppText style={[styles.bodyMuted, styles.errorBodyMain]}>
            {`This update didn't download in the app. You can still install the latest Modus ${storeFromPhrase}. Use the button to open the store when you are ready.`}
          </AppText>
          {errorMessage ? (
            <AppText style={styles.errorDetail}>{errorMessage}</AppText>
          ) : null}
          <View style={styles.buttonColumn}>
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleOpenStore}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={storeButtonLabel}
              accessibilityHint={`Opens Modus on the ${storeName}`}
            >
              <AppText style={styles.primaryButtonText}>{storeButtonLabel}</AppText>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.backTextButton}
              onPress={onBackToPrompt}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <AppText style={styles.backTextLabel}>Back</AppText>
            </TouchableOpacity>
          </View>
        </View>
      </AppUpdateShell>
    );
  }

  const showIndeterminateSpinner = isDownloading && percent < 1;
  const progressLabel =
    isRestarting || isUpdatePending ? 'Installing' : 'Downloading';

  return (
    <AppUpdateShell>
      <View style={styles.centerBlock}>
        <AppText variant="h2" style={styles.title}>
          {headline}
        </AppText>
        <AppText style={styles.bodyMuted}>
          Please keep this screen open. Your session will resume right after the app restarts.
        </AppText>

        <View style={styles.progressSection}>
          <View style={styles.progressLabels}>
            <AppText style={styles.progressCaption}>{progressLabel}</AppText>
            <AppText style={styles.progressPercent}>{percent}%</AppText>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${percent}%` }]} />
          </View>
        </View>

        {showIndeterminateSpinner ? (
          <View style={styles.spinnerRow}>
            <ActivityIndicator color="#57D6D2" size="small" />
          </View>
        ) : null}
      </View>
    </AppUpdateShell>
  );
}

const styles = StyleSheet.create({
  centerBlock: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 8,
  },
  title: {
    fontSize: 28,
    color: '#FFFFFF',
    marginBottom: 12,
    letterSpacing: -0.4,
    lineHeight: 36,
    textAlign: 'left',
  },
  bodyMuted: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.55)',
    lineHeight: 22,
    marginBottom: 32,
    textAlign: 'left',
  },
  progressSection: {
    width: '100%',
    marginBottom: 24,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressCaption: {
    fontSize: 14,
    fontFamily: 'Outfit-SemiBold',
    color: 'rgba(255, 255, 255, 0.85)',
  },
  progressPercent: {
    fontSize: 14,
    fontFamily: 'Outfit-Bold',
    color: '#57D6D2',
  },
  track: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#23908C',
  },
  spinnerRow: {
    marginTop: 8,
    alignItems: 'flex-start',
  },
  buttonColumn: {
    width: '100%',
    alignItems: 'center',
  },
  errorBodyMain: {
    marginBottom: 14,
  },
  errorDetail: {
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255, 255, 255, 0.38)',
    marginBottom: 28,
    textAlign: 'left',
  },
  primaryButton: {
    backgroundColor: '#23908C',
    borderRadius: 8,
    padding: 10,
    width: '100%',
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  primaryButtonText: {
    fontSize: 16,
    fontFamily: 'Outfit-Bold',
    lineHeight: 20,
    color: '#EBF4F6',
  },
  backTextButton: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  backTextLabel: {
    fontSize: 16,
    fontFamily: 'Outfit-SemiBold',
    color: '#FFFFFF',
  },
});
