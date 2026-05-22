import { useOnboarding } from '@/onboarding/OnboardingProvider';
import { ONBOARDING_STEPS } from '@/onboarding/onboarding.config';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface OnboardingTooltipProps {
  title: string;
  subtitle?: string;
  tip?: string;
  showProgress?: boolean;
  onNext?: () => void;
  onSkip?: () => void;
  nextLabel?: string;
  skipLabel?: string;
  style?: object;
  children?: React.ReactNode;
}

// Compact progress indicator
const ProgressDots: React.FC = () => {
  const { stepIndex } = useOnboarding();
  const totalSteps = ONBOARDING_STEPS.length;

  return (
    <View style={styles.progressContainer}>
      <View style={styles.dotsRow}>
        {Array.from({ length: totalSteps }).map((_, index) => {
          const isActive = index === stepIndex;
          const isPast = index < stepIndex;
          
          return (
            <View
              key={index}
              style={[
                styles.dot,
                isActive && styles.dotActive,
                isPast && styles.dotPast,
              ]}
            />
          );
        })}
      </View>
      <Text style={styles.progressText}>
        {stepIndex + 1} of {totalSteps}
      </Text>
    </View>
  );
};

export const OnboardingTooltip: React.FC<OnboardingTooltipProps> = ({
  title,
  subtitle,
  tip,
  showProgress = true,
  onNext,
  onSkip,
  nextLabel = 'Next',
  skipLabel = 'Skip',
  style,
  children,
}) => {
  return (
    <View style={[styles.tooltipContainer, style]}>
      <View style={styles.tooltipInner}>
        {showProgress && <ProgressDots />}
        
        <Text style={styles.title}>{title}</Text>
        
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
        
        {tip && (
          <View style={styles.tipContainer}>
            <Ionicons name="bulb-outline" size={14} color="#0D9488" />
            <Text style={styles.tip}>{tip}</Text>
          </View>
        )}
        
        {children}
        
        {/* Controls */}
        {(onNext || onSkip) && (
          <View style={styles.controls}>
            {onSkip && (
              <TouchableOpacity onPress={onSkip} style={styles.skipButton}>
                <Text style={styles.skipText}>{skipLabel}</Text>
              </TouchableOpacity>
            )}
            
            {onNext && (
              <TouchableOpacity onPress={onNext} style={styles.nextButton}>
                <Text style={styles.nextText}>{nextLabel}</Text>
                <Ionicons name="arrow-forward" size={14} color="#000000" />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    </View>
  );
};

// Keep for backwards compat but not used
export const TooltipArrow: React.FC<{
  direction?: 'up' | 'down';
  style?: object;
}> = () => null;

const styles = StyleSheet.create({
  tooltipContainer: {
    position: 'absolute',
    width: SCREEN_WIDTH - 32,
    left: 16,
    alignSelf: 'center',
  },
  tooltipInner: {
    borderRadius: 20,
    backgroundColor: '#1A1B1D',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 18,
  },
  progressContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
    marginBottom: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  dotActive: {
    backgroundColor: '#0D9488',
    width: 18,
  },
  dotPast: {
    backgroundColor: 'rgba(123, 196, 127, 0.5)',
  },
  progressText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 11,
    fontWeight: '500',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(123, 196, 127, 0.1)',
    borderRadius: 10,
    alignSelf: 'center',
  },
  tip: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 12,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
  },
  skipButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  skipText: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 14,
    fontWeight: '500',
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    gap: 6,
  },
  nextText: {
    color: '#000000',
    fontSize: 14,
    fontWeight: '600',
  },
});
