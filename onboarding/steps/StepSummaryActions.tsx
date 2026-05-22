import { ControlsOnboarding } from '@/components/ControlsOnboarding';
import { arrowPos, tooltipPos } from '@/onboarding/onboarding.position';
import { SpotlightOverlay, spotlightStyles } from '@/onboarding/OnboardingOverlay';
import { useOnboarding } from '@/onboarding/OnboardingProvider';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

export const StepSummaryActions: React.FC = () => {
  const { targets, next, skip } = useOnboarding();
  const rect = targets.meeting_summary_button;
  const rectShareButton = targets.meeting_share_button;
  
  if (!rect || !rectShareButton) return null;

  const primaryRect = rect;

  return (
    <SpotlightOverlay rect={[rect, rectShareButton]} onBackdropPress={skip}>
      <View style={[spotlightStyles.arrow, arrowPos(primaryRect)]} pointerEvents="none" />

      <View style={[styles.tooltip, tooltipPos(primaryRect)]} pointerEvents="box-none">
        <Text style={styles.title}>Continue or Share Meeting</Text>
        <Text style={styles.subtitle}>
          Tap "Continue Meeting" to resume, or use the share button to send the summary to collaborators.
        </Text>
        <ControlsOnboarding onNext={next} onSkip={skip} />
      </View>
    </SpotlightOverlay>
  );
};

const styles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    alignSelf: 'center',
    padding: 18,
    borderRadius: 20,
    maxWidth: 340,
    width: 340,
    marginHorizontal: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(0,0,0,0.88)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 8,
  },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    color: '#d1d5db',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 14,
  },
});