import { useOnboarding } from '@/onboarding/OnboardingProvider';
import { StepContext } from '@/onboarding/steps/StepContext';
import { StepContextButton } from '@/onboarding/steps/StepContextButton';
import { StepEnd } from '@/onboarding/steps/StepEnd';
import { StepExplain } from '@/onboarding/steps/StepExplain';
import { StepFactCheck } from '@/onboarding/steps/StepFactCheck';
import { StepMeetingSummary } from '@/onboarding/steps/StepMeetingSummary';
import { StepPastMeetings } from '@/onboarding/steps/StepPastMeetings';
import { StepSettingsGeneral } from '@/onboarding/steps/StepSettings';
import { StepStartMeeting } from '@/onboarding/steps/StepStartMeeting';
import { StepSuggestions } from '@/onboarding/steps/StepSuggestions';
import { StepTranscript } from '@/onboarding/steps/StepTranscript';

import React from 'react';
import { StepPastMeetingButton } from './steps/StepPastMeetingButton';
import { StepSettingsSupport } from './steps/StepSettingsSupport';
import { StepWelcome } from './steps/Welcome';

export const OnboardingSpotlight: React.FC = () => {
  const { isVisible, currentStep } = useOnboarding();

  if (!isVisible || !currentStep) return null;
  
  switch (currentStep) {
    case 'welcome':
      return <StepWelcome />;
      
    case 'start_meeting':
      return <StepStartMeeting />;

    case 'transcript_panel':
      return <StepTranscript />;

    case 'suggestions_panel':
      return <StepSuggestions />;

    case 'fact_check_panel':
      return <StepFactCheck />;

    case 'explain_panel':
      return <StepExplain />;

    case 'context_button':
      return <StepContextButton />;

    case 'context_section':
      return <StepContext />;
    
    case 'past_meetings_button':
      return <StepPastMeetingButton />;

    case 'past_meetings_list':
      return <StepPastMeetings />;

    case 'meeting_summary':
      return <StepMeetingSummary />;

    case 'settings_general':
      return <StepSettingsGeneral />;

    case 'settings_support':
      return <StepSettingsSupport />;

    case 'end_tour':
      return <StepEnd />;
    default:
      return null;
  }
};


