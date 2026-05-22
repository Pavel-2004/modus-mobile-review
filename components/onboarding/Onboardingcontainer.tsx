import AuthScreen from '@/components/AuthScreen';
import OnboardingFeatures from '@/components/onboarding/OnboardingFeatures';
import OnboardingListening from '@/components/onboarding/OnboardingListening';
import OnboardingWelcome from '@/components/onboarding/OnboardingWelcome';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';

export default function OnboardingContainer({ initialStep, hasSeenOnboarding, showAuthImmediately }: { initialStep?: number; hasSeenOnboarding?: boolean; showAuthImmediately?: 'login' | 'signup' }) {
  const { step } = useLocalSearchParams<{ step?: string }>();
  const parsedStep = step ? Number(step) : (initialStep ?? 0);
  const [currentStep, setCurrentStep] = useState(parsedStep);

  const [finished, setFinished] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | null>(showAuthImmediately ?? null);

  if (showAuthImmediately) {
    return <AuthScreen initialMode={showAuthImmediately} />;
  }

  useEffect(() => {
    if (!isNaN(parsedStep)) {
      console.log('[SETTING CURRENT STEP]', parsedStep);
      setCurrentStep(parsedStep);
    }
  }, [parsedStep]);
  

  const next = async () => {
    if (currentStep === 2) {
      await AsyncStorage.setItem('hasSeenOnboarding', 'true');
      setFinished(true);
    } else {
      setCurrentStep(prev => prev + 1);
    }
  };

  const previous = () => {
    setCurrentStep(prev => Math.max(prev - 1, 0));
  };

  const skip = async () => {
    await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    setFinished(true);
  };
  const login = async () => {
    await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    await AsyncStorage.setItem('authMode', 'login'); 
    setAuthMode('login');
    setFinished(true);
    console.log('[AUTH MODE FROM ONBOARDING CONTAINER AFTER LOGIN]', authMode);
  };
  
  const signup = async () => {
    await AsyncStorage.setItem('hasSeenOnboarding', 'true');
    await AsyncStorage.setItem('authMode', 'signup'); 
    setAuthMode('signup');
    setFinished(true);
    console.log('[AUTH MODE FROM ONBOARDING CONTAINER AFTER SIGNUP]', authMode);
  };

  if (finished) {
    return (
      <AuthScreen
        initialMode={authMode ?? 'login'}
        onLeaveAuth={() => {
          setFinished(false);
          setCurrentStep(2);
        }}
      />
    );
  }

  if (currentStep === 0)
    return <OnboardingWelcome onNext={next} onSkip={skip} onPrevious={previous} />;

  if (currentStep === 1)
    return <OnboardingListening onNext={next} onSkip={skip} onPrevious={previous} />;

  if (currentStep === 2)
    return <OnboardingFeatures onLogin={login} onSignup={signup} onPrevious={previous} hasSeenOnboarding={hasSeenOnboarding} />;

  return null;
}

