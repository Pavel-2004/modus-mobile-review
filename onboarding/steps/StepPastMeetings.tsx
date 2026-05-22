import { getTooltipPosition } from '@/onboarding/onboarding.position';
import { SpotlightOverlay } from '@/onboarding/OnboardingOverlay';
import { useOnboarding } from '@/onboarding/OnboardingProvider';
import { OnboardingTooltip } from '@/onboarding/OnboardingTooltip';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';

export const StepPastMeetings: React.FC = () => {
  const { targets, next, skip, setShouldSkipMainUI } = useOnboarding();
  const router = useRouter();
  const rect = targets.past_meetings_list;
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (rect) {
      const timer = setTimeout(() => setIsReady(true), 100);
      return () => clearTimeout(timer);
    }
  }, [rect]);

  if (!rect || !isReady) {
    return null;
  }

  const handleSkip = async () => {
    setShouldSkipMainUI(true);
    await skip();
    router.replace('/');
  };

  const position = getTooltipPosition(rect);

  return (
    <SpotlightOverlay rect={rect} onBackdropPress={handleSkip}>
      <OnboardingTooltip
        title="Past Meetings"
        subtitle="Access and filter your meeting history."
        onNext={next}
        onSkip={handleSkip}
        style={{
          top: position.top,
          bottom: position.bottom,
        }}
      />
    </SpotlightOverlay>
  );
};
