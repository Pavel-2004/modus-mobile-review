import { getTooltipPosition } from '@/onboarding/onboarding.position';
import { SpotlightOverlay } from '@/onboarding/OnboardingOverlay';
import { useOnboarding } from '@/onboarding/OnboardingProvider';
import { OnboardingTooltip } from '@/onboarding/OnboardingTooltip';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';

export const StepSettingsGeneral: React.FC = () => {
  const { targets, next, skip, setShouldSkipMainUI } = useOnboarding();
  const router = useRouter();
  const rect = targets.settings_account_button;
  const rectPrivacyButton = targets.settings_privacy_button;
  const rectManageSubscriptionButton = targets.settings_manage_subscription_button;

  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (rect && rectPrivacyButton && rectManageSubscriptionButton) {
      setTimeout(() => setIsReady(true), 100);
    }
  }, [rect, rectPrivacyButton, rectManageSubscriptionButton]);

  if (!isReady || !rect || !rectPrivacyButton || !rectManageSubscriptionButton) return null;

  const handleSkip = async () => {
    setShouldSkipMainUI(true);
    await skip();
    router.replace('/');
  };

  const handleNext = () => {
    next();
  };

  // Combine all buttons into one unified highlight area
  const combinedRect = {
    x: Math.min(rect.x, rectPrivacyButton.x, rectManageSubscriptionButton.x),
    y: Math.min(rect.y, rectPrivacyButton.y, rectManageSubscriptionButton.y),
    width: Math.max(
      rect.x + rect.width,
      rectPrivacyButton.x + rectPrivacyButton.width,
      rectManageSubscriptionButton.x + rectManageSubscriptionButton.width
    ) - Math.min(rect.x, rectPrivacyButton.x, rectManageSubscriptionButton.x),
    height: Math.max(
      rect.y + rect.height,
      rectPrivacyButton.y + rectPrivacyButton.height,
      rectManageSubscriptionButton.y + rectManageSubscriptionButton.height
    ) - Math.min(rect.y, rectPrivacyButton.y, rectManageSubscriptionButton.y),
  };

  const position = getTooltipPosition(combinedRect);

  return (
    <SpotlightOverlay rect={combinedRect} onBackdropPress={handleSkip}>
      <OnboardingTooltip
        title="Settings"
        subtitle="Manage voice, privacy, and themes."
        onNext={handleNext}
        onSkip={handleSkip}
        style={{
          top: position.top,
          bottom: position.bottom,
        }}
      />
    </SpotlightOverlay>
  );
};
