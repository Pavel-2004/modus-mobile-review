import { useOnboarding } from '@/onboarding/OnboardingProvider';
import { ONBOARDING_STEPS } from '@/onboarding/onboarding.config';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const StepWelcome: React.FC = () => {
  const { next, skip, stepIndex } = useOnboarding();
  const totalSteps = ONBOARDING_STEPS.length;

  return (
    <View style={styles.overlay}>
      <View style={styles.card}>
        <View style={styles.cardInner}>
          {/* Icon */}
          <View style={styles.iconContainer}>
            <Ionicons name="mic" size={32} color="#000000" />
          </View>
          
          <Text style={styles.welcomeLabel}>WELCOME TO MOTUS</Text>
          
          <Text style={styles.title}>
            Meet your AI powered{'\n'}proactive listener
          </Text>

          <Text style={styles.subtitle}>
            Get live transcripts, suggestions, fact checks, and summaries so you
            can stay focused on the discussion.
          </Text>
          
          {/* Feature highlights */}
          <View style={styles.featuresRow}>
            <View style={styles.featureItem}>
              <Ionicons name="document-text-outline" size={20} color="#0D9488" />
              <Text style={styles.featureText}>Transcripts</Text>
            </View>
            <View style={styles.featureItem}>
              <Ionicons name="bulb-outline" size={20} color="#0D9488" />
              <Text style={styles.featureText}>Suggestions</Text>
            </View>
            <View style={styles.featureItem}>
              <Ionicons name="checkmark-circle-outline" size={20} color="#0D9488" />
              <Text style={styles.featureText}>Fact Check</Text>
            </View>
          </View>

          {/* Progress indicator */}
          <View style={styles.progressContainer}>
            <View style={styles.dotsRow}>
              {Array.from({ length: totalSteps }).map((_, index) => (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    index === stepIndex && styles.dotActive,
                  ]}
                />
              ))}
            </View>
            <Text style={styles.progressText}>
              {stepIndex + 1} of {totalSteps}
            </Text>
          </View>

          {/* CTA Buttons */}
          <TouchableOpacity onPress={next} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Start Tour</Text>
            <Ionicons name="arrow-forward" size={18} color="#000000" />
          </TouchableOpacity>

          <TouchableOpacity onPress={skip} style={styles.skipButton}>
            <Text style={styles.skipText}>Skip for now</Text>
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
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#0D9488',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  welcomeLabel: {
    color: '#0D9488',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 12,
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
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  featuresRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 24,
    flexWrap: 'wrap',
  },
  featureItem: {
    alignItems: 'center',
    backgroundColor: 'rgba(123, 196, 127, 0.08)',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(123, 196, 127, 0.15)',
    gap: 6,
  },
  featureText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 11,
    fontWeight: '600',
  },
  progressContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  dotActive: {
    backgroundColor: '#0D9488',
    width: 24,
  },
  progressText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    fontWeight: '500',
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
    gap: 8,
    marginBottom: 12,
  },
  primaryButtonText: {
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
  },
  skipButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  skipText: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 14,
    fontWeight: '500',
  },
});
