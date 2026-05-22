import { getTooltipPosition } from '@/onboarding/onboarding.position';
import { SpotlightOverlay } from '@/onboarding/OnboardingOverlay';
import { useOnboarding } from '@/onboarding/OnboardingProvider';
import { OnboardingTooltip } from '@/onboarding/OnboardingTooltip';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';

export const StepSettingsSupport: React.FC = () => {
  const { targets, next, skip, setShouldSkipMainUI } = useOnboarding();
  const router = useRouter();
  const rectHelp = targets.settings_help_button;
  const rectSupport = targets.settings_support_button;
  const rectDocumentation = targets.settings_documentation_button;
  const [isReady, setIsReady] = useState(false);

  const rects = [rectHelp, rectSupport, rectDocumentation].filter(Boolean) as NonNullable<
    typeof rectHelp
  >[];

  useEffect(() => {
    if (rects.length > 0) {
      setTimeout(() => setIsReady(true), 100);
    }
  }, [rectHelp, rectSupport, rectDocumentation]);

  if (!isReady || rects.length === 0) return null;

  const handleSkip = async () => {
    setShouldSkipMainUI(true);
    await skip();
    router.replace('/');
  };

  const handleNext = () => {
    next();
  };

  const combinedRect = {
    x: Math.min(...rects.map((r) => r.x)),
    y: Math.min(...rects.map((r) => r.y)),
    width:
      Math.max(...rects.map((r) => r.x + r.width)) - Math.min(...rects.map((r) => r.x)),
    height:
      Math.max(...rects.map((r) => r.y + r.height)) - Math.min(...rects.map((r) => r.y)),
  };

  const position = getTooltipPosition(combinedRect);

  return (
    <SpotlightOverlay rect={combinedRect} onBackdropPress={handleSkip}>
      <OnboardingTooltip
        title="Need Help?"
        subtitle="Use the help icon (top right) for documentation and support."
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
