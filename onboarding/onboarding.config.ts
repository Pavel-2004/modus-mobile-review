export const ONBOARDING_STEPS = [
    'welcome',  
    'start_meeting',  
    'transcript_panel', 
    'suggestions_panel', 
    'fact_check_panel',
    'explain_panel',
    'context_section',
    'past_meetings_list',
    'meeting_summary',
    'settings_general',
    'settings_support',
    'end_tour',
  ] as const;
  
  export const ONBOARDING_FLOW = [
    { id: 'welcome', screen: 'main' },
    { id: 'start_meeting', screen: 'main', tab: 'startMeetingBtn' },
    { id: 'transcript_panel', screen: 'meeting', tab: 'transcript' },
    { id: 'suggestions_panel', screen: 'meeting', tab: 'suggestions' },
    { id: 'fact_check_panel', screen: 'meeting', tab: 'factCheck' },
    { id: 'explain_panel', screen: 'meeting', tab: 'explain' },
    { id: 'context_section', screen: 'meeting', tab: 'contexts'},
    { id: 'past_meetings_list', screen: 'history', tab: 'list', link: '/history' },
    { id: 'meeting_summary', screen: 'history', tab: 'summary' },
    { id: 'settings_general', screen: 'settings', tab: 'general', link: '/settings' },
    { id: 'settings_support', screen: 'settings', tab: 'support' },
    { id: 'end_tour', screen: 'main' },
  ] as const;

  export type OnboardingStep = typeof ONBOARDING_STEPS[number];
