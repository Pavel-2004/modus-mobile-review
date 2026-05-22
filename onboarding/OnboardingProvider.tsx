import { ONBOARDING_FLOW } from '@/onboarding/onboarding.config';
import type { OnboardingLink, OnboardingScreen, OnboardingStepId, OnboardingTab, TargetRect } from '@/onboarding/onboarding.types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

type TargetKey =
  | 'meeting_share_button'
  | 'settings_account_button'
  | 'settings_privacy_button'
  | 'settings_manage_subscription_button'
  | 'settings_support_button'
  | 'settings_documentation_button'
  | 'settings_help_button';
type TargetsMap = Partial<Record<OnboardingStepId | TargetKey, TargetRect>>;

interface OnboardingContextType {
  isVisible: boolean;
  stepIndex: number;
  currentStep: OnboardingStepId | null;
  currentScreen: OnboardingScreen | null;
  requiredTab: OnboardingTab | null;
  requiredLink: OnboardingLink | null;
  targets: TargetsMap;

  shouldForceMainUI: boolean;
  shouldAutoStartMeeting: boolean;
  hasShownOnboarding: boolean;
  shouldSkipMainUI: boolean;

  setHasShownOnboarding: (hasShown: boolean) => void;
  setShouldSkipMainUI: (shouldSkip: boolean) => void;
  start: () => Promise<void>;
  next: () => Promise<void>;
  skip: () => Promise<void>;
  finish: (opts?: { startMeeting?: boolean }) => Promise<void>;
  reset: () => Promise<void>;

  registerTarget: (key: OnboardingStepId | TargetKey, rect: TargetRect) => void;
  clearTargets: () => void;
}

const OnboardingContext =
  createContext<OnboardingContextType | undefined>(undefined);

const STORAGE_KEY = 'hasSeenOnboarding';

export const OnboardingProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targets, setTargets] = useState<TargetsMap>({});
  const [hasCheckedStorage, setHasCheckedStorage] = useState(false);
  const [shouldAutoStartMeeting, setShouldAutoStartMeeting] = useState(false)
  const [hasShownOnboarding, setHasShownOnboarding] = useState(true);
  const [shouldSkipMainUI, setShouldSkipMainUI] = useState(false);

  const flow = Array.isArray(ONBOARDING_FLOW) ? ONBOARDING_FLOW : [];

  /**
   * Step metadata
   */
  const currentMeta = useMemo(() => {
    return flow[stepIndex] ?? null;
  }, [flow, stepIndex]);

  const currentStep = (currentMeta?.id ?? null) as OnboardingStepId | null;
  const currentScreen = (currentMeta?.screen ?? null) as OnboardingScreen | null;
  const requiredTab = (currentMeta?.tab ?? null) as OnboardingTab | null;
  const requiredLink = (currentMeta?.link ?? null) as OnboardingLink | null;

  const shouldForceMainUI = isVisible && currentScreen === 'main';

  /**
   * Finish onboarding
   */
  const clearTargets = () => setTargets({});

  const finish = async (opts?: { startMeeting?: boolean }) => {
    console.info('[ONBOARDING] finish');
    await AsyncStorage.setItem(STORAGE_KEY, 'true');
    setIsVisible(false);
    setStepIndex(0);
    clearTargets();
    setShouldSkipMainUI(false)
    setHasShownOnboarding(true);
    if (opts?.startMeeting) {
      setShouldAutoStartMeeting(true);
    }
  };

  const start = async () => {
    console.info('[ONBOARDING] start');
    setIsVisible(true);
    setStepIndex(0);
    clearTargets();
  };

  const next = async () => {
    console.info('[ONBOARDING] next', stepIndex);
    console.info('🔍 FLOW', flow);
    if (stepIndex + 1 < flow.length) {
      setStepIndex((prev) => prev + 1);
      return;
    }

    await finish();
  };

  const skip = async () => {
    console.info('[ONBOARDING] skip');
    console.info('🔍 Skipping main UI from provider', shouldSkipMainUI);
    await finish();
  };

  const reset = async () => {
    console.info('[ONBOARDING] reset');
    await AsyncStorage.removeItem(STORAGE_KEY);
    setIsVisible(true);
    setStepIndex(0);
    clearTargets();
    setHasShownOnboarding(false);
    setShouldSkipMainUI(false);
  };

  useEffect(() => {
    const checkOnboarding = async () => {
      console.info('[ONBOARDING] checking storage');
      const hasSeen = await AsyncStorage.getItem(STORAGE_KEY);
  
      if (!hasSeen) {
        setIsVisible(true);
        setStepIndex(0);
        setHasShownOnboarding(false);
      } else {
        setHasShownOnboarding(true);
      }
  
      setHasCheckedStorage(true);
    };
  
    checkOnboarding();
  }, []);

  const registerTarget = (key: OnboardingStepId | TargetKey, rect: TargetRect) => {
    console.info('[ONBOARDING] register target', key, rect);
    setTargets((prev) => ({ ...prev, [key]: rect }));
  };

  if (!hasCheckedStorage) {
    return <>{children}</>;
  }

  return (
    <OnboardingContext.Provider
      value={{
        isVisible,
        stepIndex,
        currentStep,
        currentScreen,
        targets,
        shouldAutoStartMeeting,
        shouldForceMainUI,
        requiredTab,
        requiredLink,
        hasShownOnboarding,
        shouldSkipMainUI,
        setShouldSkipMainUI,
        setHasShownOnboarding,
        start,
        next,
        skip,
        finish,
        reset,
        registerTarget,
        clearTargets,
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
};

export const useOnboarding = () => {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used inside OnboardingProvider');
  return ctx;
};