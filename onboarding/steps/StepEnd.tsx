import { useOnboarding } from '@/onboarding/OnboardingProvider';
import { ONBOARDING_STEPS } from '@/onboarding/onboarding.config';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const StepEnd: React.FC = () => {
  const { finish } = useOnboarding();
  const router = useRouter();
  const totalSteps = ONBOARDING_STEPS.length;

  const closeOnboarding = async () => {
    await finish();
    router.push('/');
  };

  const startMeeting = async () => {
    await finish({ startMeeting: true });
    router.replace('/');
  };

  return (
    <View style={styles.overlay}>
      <View style={styles.card}>
        <View style={styles.cardInner}>
          {/* Success icon */}
          <View style={styles.iconContainer}>
            <Ionicons name="checkmark" size={36} color="#000000" />
          </View>

          {/* Progress complete indicator */}
          <View style={styles.progressComplete}>
            <View style={styles.progressDotsRow}>
              {Array.from({ length: totalSteps }).map((_, index) => (
                <View key={index} style={styles.progressDotComplete} />
              ))}
            </View>
            <Text style={styles.progressCompleteText}>Tour complete!</Text>
          </View>

          <Text style={styles.title}>You're ready to run{'\n'}your next meeting!</Text>

          <Text style={styles.subtitle}>
            Start your first meeting to see all features in action. We'll transcribe, suggest, and summarize in real time.
          </Text>

          {/* Primary CTA */}
          <TouchableOpacity style={styles.primaryButton} onPress={startMeeting}>
            <Ionicons name="mic" size={18} color="#000000" />
            <Text style={styles.primaryButtonText}>Start a test meeting</Text>
          </TouchableOpacity>

          {/* Secondary action */}
          <TouchableOpacity onPress={closeOnboarding} style={styles.secondaryButton}>
            <Text style={styles.secondaryText}>I'll explore on my own</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10, 10, 12, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    maxWidth: Math.min(360, SCREEN_WIDTH - 40),
    width: '100%',
  },
  cardInner: {
    backgroundColor: '#1A1B1D',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  iconContainer: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#0D9488',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  progressComplete: {
    alignItems: 'center',
    marginBottom: 20,
  },
  progressDotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    marginBottom: 8,
  },
  progressDotComplete: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0D9488',
  },
  progressCompleteText: {
    color: '#0D9488',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 14,
    lineHeight: 30,
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 24,
    paddingHorizontal: 8,
  },
  primaryButton: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 16,
    gap: 10,
    marginBottom: 12,
  },
  primaryButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  secondaryText: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 14,
    fontWeight: '500',
  },
});
