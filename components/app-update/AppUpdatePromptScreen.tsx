import { AppUpdateShell } from '@/components/app-update/AppUpdateShell';
import { AppText } from '@/components/ui/AppText';
import { Platform, StyleSheet, TouchableOpacity, View } from 'react-native';

export type AppUpdatePromptScreenProps = {
  onContinue: () => void;
  onCancel: () => void;
};

export function AppUpdatePromptScreen({ onContinue, onCancel }: AppUpdatePromptScreenProps) {
  const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play Store';

  return (
    <AppUpdateShell>
      <View style={styles.centerBlock}>
        <AppText variant="h2" style={styles.heroTitle}>
          Update your application{'\n'}to the latest version
        </AppText>

        <AppText style={styles.bodyText}>
          We’ve prepared a new release with refined features, clearer flows, and performance you’ll
          feel every day. It’s available on the {storeName}, update now to enjoy the
          latest Modus experience.
        </AppText>

        <TouchableOpacity style={styles.primaryButton} onPress={onContinue} activeOpacity={0.85}>
          <AppText style={styles.primaryButtonText}>Update now</AppText>
        </TouchableOpacity>

        <TouchableOpacity style={styles.secondaryButton} onPress={onCancel} activeOpacity={0.85}>
          <AppText style={styles.secondaryButtonText}>Not now</AppText>
        </TouchableOpacity>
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
  heroTitle: {
    fontSize: 32,
    color: '#FFFFFF',
    marginBottom: 36,
    paddingRight: 18,
    letterSpacing: -0.5,
    lineHeight: 40,
    textAlign: 'left',
  },
  bodyText: {
    fontSize: 15,
    color: 'rgba(255, 255, 255, 0.6)',
    lineHeight: 22,
    marginBottom: 36,
    textAlign: 'left',
  },
  primaryButton: {
    backgroundColor: '#23908C',
    borderRadius: 8,
    padding: 10,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
    marginBottom: 16,
  },
  primaryButtonText: {
    fontSize: 16,
    fontFamily: 'Outfit-Bold',
    lineHeight: 20,
    color: '#EBF4F6',
  },
  secondaryButton: {
    backgroundColor: '#EBF4F6',
    borderRadius: 8,
    padding: 10,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    height: 50,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontFamily: 'Outfit-Bold',
    lineHeight: 20,
    color: '#114644',
  },
});
